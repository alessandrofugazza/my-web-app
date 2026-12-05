export interface ResourceFields {
  comment: string
  relevance: string
  link: string
}

export const emptyResourceFields: ResourceFields = { comment: '', relevance: '', link: '' }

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
