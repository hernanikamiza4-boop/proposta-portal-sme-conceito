import { useAuthStore } from './auth-store';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export async function downloadDocument(documentId: string, fileName: string): Promise<void> {
  const token = useAuthStore.getState().accessToken;
  if (!token) throw new Error('Inicie sessão para transferir este documento.');
  const response = await fetch(`${API_URL}/requests/documents/${documentId}/content`, {
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null) as { message?: string } | null;
    throw new Error(result?.message ?? 'Não foi possível transferir o documento.');
  }
  const objectUrl = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(objectUrl);
}
