(() => {
    function isValidBibleStrongTranslationData(data) {
        return data?.formatVersion === 1 &&
            data.language === 'zh-Hant' &&
            data.entries &&
            typeof data.entries === 'object' &&
            !Array.isArray(data.entries);
    }

    function getBibleStrongGlossTranslation(data, strongId, sourceGloss) {
        if (!isValidBibleStrongTranslationData(data)) {
            throw new Error('Invalid Traditional Chinese Strong translation data');
        }

        const entry = data.entries[strongId];
        if (!entry || entry.gloss !== sourceGloss) return sourceGloss;
        return entry.zhHant || sourceGloss;
    }

    window.BibleStrongTranslation = Object.freeze({
        isValid: isValidBibleStrongTranslationData,
        getGloss: getBibleStrongGlossTranslation
    });
})();
