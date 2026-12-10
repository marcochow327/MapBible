import { useEffect, useRef, useState, type AnimationEvent, type ReactNode } from 'react';

export type ShareMediaFiles = {
    image: File;
    video?: File | null;
    videoPending?: boolean;
};

export type ShareModalProps = {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    subtitle: string;
    characterElement?: ReactNode;
    characterAssetUrl?: string;
    onExportMedia: () => Promise<ShareMediaFiles> | ShareMediaFiles;
};

type RevealSpark = {
    left: number;
    size: number;
    delay: number;
};

const SAVE_ACTIONS = [
    { label: '儲存照片', glyph: '↓', kind: 'photo' },
    { label: '儲存影片', glyph: '▶', kind: 'video' },
] as const;

function canShareFile(file: File | null | undefined): file is File {
    if (!file || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
        return false;
    }
    try {
        return navigator.canShare({ files: [file] });
    } catch (error) {
        console.warn('Unable to check whether this file can be shared:', error);
        return false;
    }
}

function downloadFile(file: File) {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function isAppleMobileDevice() {
    return /iPhone|iPad|iPod/.test(navigator.userAgent)
        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function createRevealSparks(): RevealSpark[] {
    return Array.from({ length: 14 }, () => ({
        left: 4 + Math.random() * 92,
        size: 3 + Math.random() * 5,
        delay: Math.round(Math.random() * 500)
    }));
}

export function ShareModal({
    isOpen,
    onClose,
    title,
    subtitle,
    characterElement,
    characterAssetUrl,
    onExportMedia
}: ShareModalProps) {
    const [media, setMedia] = useState<ShareMediaFiles | null>(null);
    const [preparationError, setPreparationError] = useState('');
    const [toast, setToast] = useState('');
    const [previewUrl, setPreviewUrl] = useState('');
    const [videoPreviewUrl, setVideoPreviewUrl] = useState('');
    const [videoRevealStarted, setVideoRevealStarted] = useState(false);
    const [videoRevealed, setVideoRevealed] = useState(false);
    const [revealSparks, setRevealSparks] = useState<RevealSpark[]>([]);
    const closeButtonRef = useRef<HTMLButtonElement>(null);
    const toastTimerRef = useRef<number | null>(null);
    const videoRevealStartedRef = useRef(false);

    useEffect(() => {
        if (!isOpen) return;
        let cancelled = false;
        setMedia(null);
        setPreparationError('');
        Promise.resolve()
            .then(onExportMedia)
            .then(files => {
                if (!files.image) throw new Error('The share card image was not generated.');
                if (!cancelled) setMedia(files);
            })
            .catch(error => {
                if (cancelled) return;
                console.error('Unable to prepare share media:', error);
                setPreparationError('Could not prepare the share card. Close this screen and try again.');
            });
        return () => {
            cancelled = true;
        };
    }, [isOpen, onExportMedia]);

    useEffect(() => {
        if (!media?.image) {
            setPreviewUrl('');
            return;
        }
        const url = URL.createObjectURL(media.image);
        setPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [media?.image]);

    useEffect(() => {
        videoRevealStartedRef.current = false;
        setVideoRevealStarted(false);
        setVideoRevealed(false);
        setRevealSparks([]);
        if (!media?.video) {
            setVideoPreviewUrl('');
            return;
        }
        const url = URL.createObjectURL(media.video);
        setVideoPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [media?.video]);

    useEffect(() => {
        if (!isOpen) return;
        const previousOverflow = document.body.style.overflow;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.body.style.overflow = 'hidden';
        document.addEventListener('keydown', handleKeyDown);
        closeButtonRef.current?.focus();
        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, onClose]);

    useEffect(() => () => {
        if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    }, []);

    if (!isOpen) return null;

    const announce = (message: string) => {
        if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
        setToast(message);
        toastTimerRef.current = window.setTimeout(() => setToast(''), 2800);
    };

    const saveMedia = (kind: 'photo' | 'video') => {
        if (!media) return;
        const file = kind === 'photo' ? media.image : media.video;
        if (!file) return;

        if (isAppleMobileDevice()) {
            if (!canShareFile(file)) {
                announce(window.isSecureContext
                    ? 'This browser cannot open the iOS save sheet for this file.'
                    : 'Open the HTTPS site on your iPhone to save without opening a file preview.');
                return;
            }
            try {
                const sharePromise = navigator.share({ files: [file] });
                void sharePromise.then(
                    () => announce('Save sheet opened.'),
                    error => {
                        if (error?.name === 'AbortError') return;
                        console.error('Unable to open the iOS save sheet:', error);
                        announce('Could not open the iOS save sheet. Please try again.');
                    }
                );
            } catch (error) {
                console.error('Unable to open the iOS save sheet:', error);
                announce('Could not open the iOS save sheet. Please try again.');
            }
            return;
        }

        try {
            downloadFile(file);
            announce(`${kind === 'photo' ? 'Share photo' : 'Share video'} downloaded.`);
        } catch (error) {
            console.error(`Unable to download share ${kind}:`, error);
            announce('Download failed. Please try again.');
        }
    };

    const revealVideoPreview = () => {
        if (videoRevealStartedRef.current || videoRevealed) return;
        videoRevealStartedRef.current = true;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            setVideoRevealed(true);
            return;
        }
        setRevealSparks(createRevealSparks());
        setVideoRevealStarted(true);
    };

    const finishVideoReveal = (event: AnimationEvent<HTMLDivElement>) => {
        if (event.target !== event.currentTarget) return;
        setVideoRevealStarted(false);
        setVideoRevealed(true);
    };

    return (
        <div
            className="share-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-modal-title"
            onClick={event => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <header className="share-modal__header">
                <button
                    ref={closeButtonRef}
                    className="share-modal__close"
                    type="button"
                    aria-label="Close share screen"
                    onClick={onClose}
                >
                    <span aria-hidden="true">×</span>
                </button>
                <h1 id="share-modal-title">分享</h1>
                <span className="share-modal__header-spacer" aria-hidden="true" />
            </header>

            <main className="share-modal__stage">
                <article
                    className={`share-modal__card${videoPreviewUrl ? ' has-video-preview' : ''}${videoRevealed ? ' is-video-revealed' : ''}`}
                    aria-label={`${title} share card`}
                >
                    {previewUrl
                        ? <img
                            className="share-modal__poster"
                            src={previewUrl}
                            alt={`${title} · ${subtitle} share card preview`}
                            aria-hidden={videoRevealed}
                        />
                        : <div className="share-modal__scene">
                            <div className="share-modal__spotlight" aria-hidden="true" />
                            <div className="share-modal__pedestal" aria-hidden="true">
                                <span />
                            </div>
                            <div className="share-modal__character" aria-label={title}>
                                {characterElement || (characterAssetUrl
                                    ? <img src={characterAssetUrl} alt={title} />
                                    : <span className="share-modal__character-placeholder" aria-hidden="true">
                                        {title.slice(0, 1)}
                                    </span>)}
                            </div>
                        </div>
                    }
                    {videoPreviewUrl && (
                        <div
                            className={`share-modal__video-reveal${videoRevealStarted ? ' is-sweeping' : ''}${videoRevealed ? ' is-revealed' : ''}`}
                            onAnimationEnd={finishVideoReveal}
                        >
                            <video
                                className="share-modal__video"
                                src={videoPreviewUrl}
                                autoPlay
                                loop
                                muted
                                playsInline
                                preload="auto"
                                aria-hidden="true"
                                onCanPlay={revealVideoPreview}
                            />
                        </div>
                    )}
                    {videoRevealStarted && (
                        <div className="share-modal__reveal-sweep" aria-hidden="true">
                            <div className="share-modal__reveal-beam">
                                {revealSparks.map((spark, index) => (
                                    <span
                                        key={index}
                                        className="share-modal__reveal-spark"
                                        style={{
                                            left: `${spark.left}%`,
                                            width: `${spark.size}px`,
                                            height: `${spark.size}px`,
                                            animationDelay: `${spark.delay}ms`
                                        }}
                                    />
                                ))}
                            </div>
                        </div>
                    )}
                </article>
            </main>

            <nav className="share-modal__actions" aria-label="Save share media">
                {SAVE_ACTIONS.map(action => (
                    <button
                        key={action.kind}
                        className={`share-modal__action share-modal__action--${action.kind}`}
                        type="button"
                        disabled={!media || (action.kind === 'video' && !media.video)}
                        onClick={() => saveMedia(action.kind)}
                        aria-label={action.label}
                    >
                        <span className="share-modal__action-icon" aria-hidden="true">
                            {action.glyph}
                        </span>
                        <span className="share-modal__action-label">{action.label}</span>
                    </button>
                ))}
            </nav>

            <p className="share-modal__status" role="status" aria-live="polite">
                {preparationError || toast || (!media
                    ? 'Preparing your share card…'
                    : media.videoPending
                        ? '影片正在準備中；可先儲存照片。'
                        : !media.video
                            ? '影片無法提供；仍可儲存照片。'
                            : '')}
            </p>
        </div>
    );
}
