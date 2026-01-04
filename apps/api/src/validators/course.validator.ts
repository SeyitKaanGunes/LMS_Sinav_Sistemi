import { z } from 'zod';

export const createCourseSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  description: z.string().optional(),
});

export const updateCourseSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional(),
});

export const createModuleSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  order: z.number().int().min(0).optional(),
});

export const createContentSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  type: z.enum(['PDF', 'VIDEO']),
  url: z.string().url().optional(),
  order: z.number().int().min(0).optional(),
});

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type CreateModuleInput = z.infer<typeof createModuleSchema>;
export type CreateContentInput = z.infer<typeof createContentSchema>;
