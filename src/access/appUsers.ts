import type { Access } from 'payload'

export const isAppUser = (user: { collection?: string } | null | undefined) =>
  user?.collection === 'users'

export const appUserOnly: Access = ({ req }) => isAppUser(req.user)

export const ownDocument =
  (field: string): Access =>
  ({ req }) => {
    if (!isAppUser(req.user)) return false
    return { [field]: { equals: req.user!.id } }
  }

export const participantDocument =
  (field = 'participants'): Access =>
  ({ req }) => {
    if (!isAppUser(req.user)) return false
    return { [field]: { contains: req.user!.id } }
  }
