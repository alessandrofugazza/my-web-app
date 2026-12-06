export interface ResourceFields {
  comment: string
  relevance: string
  link: string
}

export const emptyResourceFields: ResourceFields = { comment: '', relevance: '', link: '' }

export interface ResourceDetails extends ResourceFields {
  quote: string
  sourceId: string
}

export const retainedResourceSource = '__retained_source__'
export const emptyResourceDetails: ResourceDetails = { ...emptyResourceFields, quote: '', sourceId: '' }

export function resourceValues(fields: ResourceFields) {
  const link = fields.link.trim()
  if (link) {
    try {
      const url = new URL(link)
      if (!['http:', 'https:'].includes(url.protocol) || /\s/.test(link)) {
        return { error: 'Enter a valid HTTP or HTTPS link.' } as const
      }
    } catch {
      return { error: 'Enter a valid HTTP or HTTPS link.' } as const
    }
  }
  if (fields.relevance && !['1', '2', '3', '4', '5'].includes(fields.relevance)) {
    return { error: 'Select a relevance from 1 to 5.' } as const
  }
  return {
    error: null,
    values: {
      resource_comment: fields.comment.trim() || null,
      resource_relevance: fields.relevance ? Number(fields.relevance) : null,
      resource_link: link || null,
    },
  } as const
}

export function resourceDetailsValues(fields: ResourceDetails, sourceIds: readonly string[], retainedName: string | null = null) {
  const resource = resourceValues(fields)
  if (resource.error) return resource
  if (fields.quote.length > 10000) return { error: 'Quote must be at most 10000 characters.' } as const
  if (fields.sourceId === retainedResourceSource && !retainedName) return { error: 'The saved source is no longer available.' } as const
  if (fields.sourceId && fields.sourceId !== retainedResourceSource && !sourceIds.includes(fields.sourceId)) {
    return { error: 'Select an available source.' } as const
  }
  return {
    error: null,
    values: {
      ...resource.values,
      resource_quote: fields.quote.trim() ? fields.quote : null,
      resource_source_id: fields.sourceId && fields.sourceId !== retainedResourceSource ? fields.sourceId : null,
      resource_source_name: fields.sourceId === retainedResourceSource ? retainedName : null,
    },
  } as const
}

export function topicCheckOutValues(title: string, fields: Pick<ResourceFields, 'comment' | 'link'>) {
  const content = title.trim()
  if (!content || content.length > 200) return { error: 'Enter a title of up to 200 characters.' } as const
  if (fields.comment.length > 2000) return { error: 'Comment must be at most 2000 characters.' } as const
  if (fields.link.trim().length > 2048) return { error: 'Link must be at most 2048 characters.' } as const
  const resource = resourceValues({ ...fields, relevance: '' })
  if (resource.error) return resource
  return { error: null, values: { content, ...resource.values } } as const
}
