/** Course menus, pages and folders as the tools return them. */
import { z } from "zod";

/** A course on the user's list. */
export const CourseInfo = z.object({
  key: z.string(),
  title: z.string(),
  reference: z.string(),
  semester: z.string(),
  url: z.string(),
});

/** One entry of a course menu. */
export const MenuNode = z.object({
  id: z.string(),
  title: z.string(),
  type: z.string(),
  depth: z.number().int(),
  parent_id: z.string().nullable(),
  url: z.string(),
});

/** The readable content of a course node. */
export const Page = z.object({ title: z.string(), markdown: z.string(), url: z.string() });

/** A file or subfolder in a folder node. */
export const FolderItem = z.object({
  name: z.string(),
  is_folder: z.boolean(),
  type: z.string(),
  size: z.string(),
  created_by: z.string(),
});

/** The contents of one folder. */
export const Folder = z.object({ path: z.string(), url: z.string(), entries: z.array(FolderItem) });

/** One part of the text of a course file. */
export const FileText = z.object({
  name: z.string(),
  url: z.string(),
  part: z.number().int(),
  parts: z.number().int(),
  text: z.string(),
});
