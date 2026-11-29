export type ContactType = "personal" | "professional";

export interface Contact {
  _id: string;
  name: string;
  email?: string;
  phone?: string;
  type: ContactType;
}

export type ContactInput = Omit<Contact, "_id">;

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface ContactPage {
  contacts: Contact[];
  total: number;
  limit: number;
  offset: number;
}

export interface ContactExportItem {
  name: string;
  email?: string;
  phone?: string;
  type: ContactType;
  createdAt: string;
  updatedAt: string;
}

export interface ContactExport {
  version: 1;
  exportedAt: string;
  contacts: ContactExportItem[];
}
