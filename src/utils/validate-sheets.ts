import { z } from 'zod';

// Location schema - validates and migrates Google Sheets data to Location interface
export const locationSchema = z
  .object({
    id: z.number().int().positive(),
    name: z.string().min(1, 'Location name is required'),
    name_also: z.string().optional().default(''),
    exclusions: z.string().optional().default(''),
    en: z.string().min(1, 'English name is required'),
    pos: z
      .tuple([z.number().finite(), z.number().finite()])
      .refine(([lat, lng]) => !isNaN(lat) && !isNaN(lng), 'Position must be valid coordinates'),
    history: z.string().optional().default(''),
    verse_confirm: z.string().optional().default(''),
    verse: z
      .object({
        ref: z.string().min(1, 'Verse reference is required'),
        text: z.string().optional().default(''),
      })
      .optional(),
  })
  .strict();

// JourneyPoint schema
export const journeyPointSchema = z
  .object({
    id: z.number().int().positive(),
    name: z.string().min(1, 'Journey point name is required'),
    description: z.string().optional().default(''),
    locations: z.array(locationSchema).default([]),
  })
  .strict();

// FamilyPerson schema
export const familyPersonSchema = z
  .object({
    id: z.number().int().positive(),
    name: z.string().min(1, 'Person name is required'),
    relationship: z.string().optional().default(''),
    image: z.string().optional().default(''),
  })
  .strict();

// BibleBook schema
export const bibleBookSchema = z
  .object({
    id: z.number().int().positive(),
    name: z.string().min(1, 'Book name is required'),
    abbreviation: z
      .string()
      .regex(/^[A-Z]{1,4}$/, 'Abbreviation must be 1-4 uppercase letters')
      .optional()
      .default(''),
  })
  .strict();

// BibleVerse schema
export const bibleVerseSchema = z
  .object({
    bookId: z.number().int().positive(),
    chapter: z.number().int().positive(),
    verse: z.number().int().positive(),
    text: z.string().min(1, 'Verse text is required'),
    reference: z.string().optional().default(''),
  })
  .strict();

// Type-safe parsed types
export type Location = z.infer<typeof locationSchema>;
export type JourneyPoint = z.infer<typeof journeyPointSchema>;
export type FamilyPerson = z.infer<typeof familyPersonSchema>;
export type BibleBook = z.infer<typeof bibleBookSchema>;
export type BibleVerse = z.infer<typeof bibleVerseSchema>;

// Legacy format migrator
export function migrateLegacyLocation(data: any): Location {
  const verseData = data.verse;
  let verseObj: { ref: string; text: string };
  if (verseData && typeof verseData === 'object' && !Array.isArray(verseData)) {
    verseObj = {
      ref: verseData.ref || '',
      text: verseData.text || '',
    };
  } else if (typeof verseData === 'string') {
    verseObj = {
      ref: verseData,
      text: '',
    };
  } else {
    verseObj = {
      ref: '',
      text: '',
    };
  }

  return locationSchema.parse({
    id: data.id ?? 0,
    name: data.name || 'Unnamed Location',
    name_also: data.name_also || '',
    exclusions: data.exclusions || '',
    en: data.en || data.name || '',
    pos: data.pos ? [Number(data.pos[0]), Number(data.pos[1])] : [0, 0],
    history: data.history || '',
    verse_confirm: data.verse_confirm || '',
    verse: verseObj,
  });
}

export function migrateLegacyJourneyPoint(data: any): JourneyPoint {
  return journeyPointSchema.parse({
    id: data.id ?? 0,
    name: data.name || 'Unnamed Journey',
    description: data.description || '',
    locations: (data.locations || []).map(migrateLegacyLocation),
  });
}

export function migrateLegacyFamilyPerson(data: any): FamilyPerson {
  return familyPersonSchema.parse({
    id: data.id ?? 0,
    name: data.name || 'Unnamed Person',
    relationship: data.relationship || '',
    image: data.image || '',
  });
}

export function migrateLegacyBibleBook(data: any): BibleBook {
  return bibleBookSchema.parse({
    id: data.id ?? 0,
    name: data.name || 'Unknown Book',
    abbreviation: data.abbreviation || '',
  });
}

export function migrateLegacyBibleVerse(data: any): BibleVerse {
  return bibleVerseSchema.parse({
    bookId: data.bookId ?? 1,
    chapter: data.chapter ?? 1,
    verse: data.verse ?? 1,
    text: data.text || '',
    reference: data.reference || '',
  });
}

// Validate Google Sheets CSV row and convert to typed object
export function validateSheetsLocationRow(row: any): Location {
  return migrateLegacyLocation(row);
}

export function validateSheetsJourneyRow(row: any): JourneyPoint {
  return migrateLegacyJourneyPoint(row);
}

export function validateSheetsFamilyRow(row: any): FamilyPerson {
  return migrateLegacyFamilyPerson(row);
}
