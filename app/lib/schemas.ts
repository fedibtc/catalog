import { z } from "zod"
import { categoryCodes } from "./categories"
import { countryCodes } from "./countries"

export const groupSchema = z.object({
    title: z.string(),
    order: z.number(),
})

export type ModGroup = z.infer<typeof groupSchema>

export const modSchema = z.object({
    name: z.string(),
    id: z.string(),
    url: z.string(),
    iconUrl: z.string(),
    description: z.string(),
    extendedDescription: z.string().optional(),
    privacyPolicyUrl: z.string().url().optional(),
    categoryCode: z.enum(categoryCodes),
    supportedCountryCodes: z.array(z.enum(countryCodes)).optional().default([]),
    keywords: z.array(z.string()).optional().default([]),
    // the day the mini app entered the catalog, YYYY-MM-DD
    dateAdded: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

export type Mod = z.infer<typeof modSchema>
