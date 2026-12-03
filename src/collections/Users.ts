import type { CollectionConfig, FieldAccess } from 'payload'
import { isAppUser } from '@/access/appUsers'

const privateIdentityRead: FieldAccess = ({ req, id }) =>
  req.user?.collection === 'admins' || (isAppUser(req.user) && req.user?.id === id)

export const Users: CollectionConfig = {
  slug: 'users',
  auth: {
    tokenExpiration: 60 * 60 * 24 * 14,
    maxLoginAttempts: 8,
    lockTime: 10 * 60 * 1000,
  },
  admin: {
    hidden: true,
    useAsTitle: 'displayName',
  },
  access: {
    create: () => true,
    read: ({ req }) => {
      if (req.user?.collection === 'admins') return true
      if (isAppUser(req.user)) return { id: { equals: req.user!.id } }
      return false
    },
    update: ({ req, id }) => isAppUser(req.user) && req.user?.id === id,
    delete: ({ req, id }) => isAppUser(req.user) && req.user?.id === id,
  },
  hooks: {
    beforeChange: [
      ({ data, operation }) => {
        if (operation === 'create') data.studentVerificationRequired = true
        return data
      },
    ],
  },
  fields: [
    {
      name: 'email',
      type: 'email',
      access: {
        read: ({ req, id }) => isAppUser(req.user) && req.user?.id === id,
        update: ({ req, id }) => isAppUser(req.user) && req.user?.id === id,
      },
    },
    { name: 'displayName', type: 'text', required: true, maxLength: 60 },
    { name: 'username', type: 'text', required: true, unique: true, index: true, maxLength: 30 },
    { name: 'avatar', type: 'upload', relationTo: 'media' },
    { name: 'bio', type: 'textarea', maxLength: 240 },
    { name: 'location', type: 'text', maxLength: 80 },
    {
      name: 'paymentMethods',
      type: 'select',
      hasMany: true,
      options: [
        { label: 'Online banking', value: 'online-banking' },
        { label: 'Credit / debit card', value: 'card' },
        { label: 'Physical meeting (cash)', value: 'cash' },
        { label: 'Touch ‘n Go eWallet', value: 'tng-ewallet' },
      ],
      defaultValue: ['card', 'cash'],
    },
    {
      name: 'verificationStatus',
      type: 'select',
      options: ['unverified', 'pending', 'verified'],
      defaultValue: 'unverified',
      saveToJWT: true,
      access: { create: () => false, update: () => false },
    },
    {
      name: 'verificationMethod',
      type: 'select',
      options: ['email', 'phone', 'identity'],
      access: { create: () => false, read: privateIdentityRead, update: () => false },
    },
    {
      name: 'verifiedAt',
      type: 'date',
      access: { create: () => false, read: privateIdentityRead, update: () => false },
    },
    {
      name: 'university',
      type: 'text',
      maxLength: 100,
      access: { create: () => false, read: privateIdentityRead, update: () => false },
    },
    {
      name: 'studentVerificationRequired',
      type: 'checkbox',
      defaultValue: false,
      saveToJWT: true,
      access: { create: () => false, read: privateIdentityRead, update: () => false },
    },
    {
      name: 'accountStatus',
      type: 'select',
      options: ['active', 'suspended'],
      defaultValue: 'active',
      required: true,
      saveToJWT: true,
      access: { create: () => false, update: () => false },
    },
    {
      name: 'rating',
      type: 'number',
      defaultValue: 0,
      min: 0,
      max: 5,
      access: { create: () => false, update: () => false },
    },
    {
      name: 'reviewCount',
      type: 'number',
      defaultValue: 0,
      min: 0,
      access: { create: () => false, update: () => false },
    },
    {
      name: 'completedTransactionCount',
      type: 'number',
      defaultValue: 0,
      min: 0,
      access: { create: () => false, update: () => false },
    },
  ],
  timestamps: true,
}
