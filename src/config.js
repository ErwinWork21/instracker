// Supabase configuration
// Replace with your actual Supabase project URL and anon key
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://uyewcqknwdpmjqhkclba.supabase.co'
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_K8ED4KUKDpLDGSnEMgjHcA_UuvoHo9l'

export const PROGRAMS = ['Kinder', 'Junior', 'Coder']
export const TERM_OPTIONS = ['Foundation 1', 'Foundation 2', 'Term 1', 'Term 2', 'Term 3', 'Term 4']
export const SUBSCRIPTION_OPTIONS = ['Subscription 1', 'Subscription 2', 'Subscription 3', 'Subscription 4']
export const CODER_LEVEL_GROUPS = [
  { group: 'Basic', levels: ['Basic 1', 'Basic 2'] },
  { group: 'Intermediate', levels: ['Intermediate 1', 'Intermediate 2'] },
  { group: 'Advance', levels: ['Advance 1', 'Advance 2', 'Advance 3'] },
]
export const CODER_LEVELS = CODER_LEVEL_GROUPS.flatMap(g => g.levels)
export const STATUSES = ['On Progress', 'Completed', 'Graduate']

