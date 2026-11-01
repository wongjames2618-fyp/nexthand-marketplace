import type { CollectionConfig } from 'payload'

import { createFolderField, createTagField } from 'payload'
import { isAppUser } from '@/access/appUsers'

export const Media: CollectionConfig = {
  slug: 'media',
  access: {
    create: ({ req }) => req.user?.collection === 'admins' || isAppUser(req.user),
    delete: ({ req }) => {
      if (req.user?.collection === 'admins') return true
      if (!isAppUser(req.user)) return false
      return { uploadedBy: { equals: req.user!.id } }
    },
    read: () => true,
    update: ({ req }) => {
      if (req.user?.collection === 'admins') return true
      if (!isAppUser(req.user)) return false
      return { uploadedBy: { equals: req.user!.id } }
    },
  },
  hooks: {
    beforeChange: [
      ({ data, operation, req }) => {
        if (operation === 'create' && isAppUser(req.user)) data.uploadedBy = req.user!.id
        return data
      },
    ],
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
    {
      name: 'uploadedBy',
      type: 'relationship',
      relationTo: 'users',
      access: {
        create: ({ req }) => req.user?.collection === 'admins',
        update: ({ req }) => req.user?.collection === 'admins',
      },
    },
    createFolderField({ relationTo: 'folders' }),
    createTagField({ relationTo: 'tags' }),
  ],
  upload: {
    mimeTypes: ['image/*'],
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'public, max-age=3600, s-maxage=3600')
      return headers
    },
  },
}
