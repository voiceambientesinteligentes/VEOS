// Endereco e chave PUBLICA do Supabase (feita para ficar no navegador).
// A autorizacao real fica no codigo da funcao api (login + cadastro em `membros`, com a chave de servico no servidor). O RLS do banco, sem politicas, nega o acesso direto de anon/authenticated.
export const SUPABASE_URL = "https://vkrwxvnfstvriibjwuvw.supabase.co";
export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZrcnd4dm5mc3R2cmlpYmp3dXZ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3NzQ1MzMsImV4cCI6MjEwNjM1MDUzM30.Xy5ZriNrN5u6lUYOXOMJ1HLcwPTyeoEGKNE3yLWp-B0";
