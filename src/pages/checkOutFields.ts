import { resourceValues } from './resourceFields.ts'

export interface CheckOutFields {
  title: string
  categoryId: string
  priority: string
  comment: string
  link: string
  onHold: boolean
}

export const emptyCheckOutFields: CheckOutFields = {
  title: '', categoryId: '', priority: '', comment: '', link: '', onHold: false,
}

export function checkOutValues(fields: CheckOutFields, categoryIds: readonly string[]) {
  const title = fields.title.trim()
  if (!title || title.length > 200) return { error: 'Enter a title of up to 200 characters.' } as const
  if (fields.categoryId && !categoryIds.includes(fields.categoryId)) return { error: 'Choose an available category.' } as const
  if (fields.comment.length > 2000) return { error: 'Comment must be at most 2000 characters.' } as const
  if (fields.link.trim().length > 2048) return { error: 'Link must be at most 2048 characters.' } as const
  const resource = resourceValues({ comment: fields.comment, relevance: fields.priority, link: fields.link })
  if (resource.error) {
    return { error: resource.error === 'Select a relevance from 1 to 5.' ? 'Select a priority from 1 to 5.' : resource.error } as const
  }
  return {
    error: null,
    values: {
      title, category_id: fields.categoryId || null, priority: resource.values.resource_relevance,
      comment: resource.values.resource_comment, link: resource.values.resource_link, on_hold: fields.onHold,
    },
  } as const
}
