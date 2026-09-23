export class ApiError extends Error {
  constructor(public status: number, message = 'Não foi possível concluir a solicitação') { super(message) }
}

export async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, { ...options, credentials: 'include', headers: { 'Content-Type': 'application/json', ...options?.headers } })
  if (response.status === 401) { window.location.href = '/' }
  if (!response.ok) throw new ApiError(response.status)
  return response.json()
}
// TODO: replace mock service with authenticated API
