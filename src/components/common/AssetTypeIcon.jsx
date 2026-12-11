import { Landmark, Wallet, Mail, Users, Cloud, KeyRound, FileText, Layers } from 'lucide-react'
const ICONS = { BankAccount: Landmark, Cryptocurrency: Wallet, EmailAccount: Mail, SocialMedia: Users, CloudStorage: Cloud, Credential: KeyRound, Document: FileText, Other: Layers }
export default function AssetTypeIcon({ category, size = 22 }) {
  const Icon = ICONS[category] || Layers
  return <Icon size={size} aria-hidden="true" />
}
