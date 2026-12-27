import { z } from "zod";
import { CONTACT_TYPES } from "./models/Contact.js";

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  email: z.string().trim().toLowerCase().email("Please include a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Please include a valid email"),
  password: z.string().min(1, "Password is required"),
});

const optionalText = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((v) => (v === "" ? undefined : v));

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please include a valid email")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  phone: optionalText,
  type: z.enum(CONTACT_TYPES).default("personal"),
});

/**
 * Partial update: every field is optional and nothing has a default. `contactSchema.partial()` would keep the
 * "personal" default on `type`, so a `{ name }`-only update would silently reset a professional contact.
 */
/** CK-25: an empty value on update means remove the stored field (null); an omitted value keeps it. */
const clearValue = z
  .string()
  .trim()
  .length(0)
  .transform(() => null);

export const contactUpdateSchema = contactSchema.partial().extend({
  email: z
    .union([
      clearValue,
      z.string().trim().toLowerCase().email("Please include a valid email"),
    ], { error: "Please include a valid email" })
    .optional(),
  phone: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v === "" ? null : v)),
  type: z.enum(CONTACT_TYPES).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ContactInput = z.infer<typeof contactSchema>;

export const contactExportItemSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email().optional(),
  phone: z.string().max(200).optional(),
  type: z.enum(CONTACT_TYPES),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const contactExportSchema = z.object({
  version: z.literal(1),
  exportedAt: z.iso.datetime(),
  contacts: z.array(contactExportItemSchema),
});

export type ContactExport = z.infer<typeof contactExportSchema>;
export type ContactExportItem = z.infer<typeof contactExportItemSchema>;
