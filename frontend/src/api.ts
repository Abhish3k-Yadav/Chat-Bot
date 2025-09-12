export interface BackendChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  name?: string;
}

export interface ChatResponse {
  messages: BackendChatMessage[];
}

export async function postChat(
  message: string,
  history: BackendChatMessage[] = []
): Promise<BackendChatMessage[]> {
  const baseUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3002';

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    const res = await fetch(`${baseUrl}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ message, history }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`Server error: ${res.status}`);
    }

    const data = (await res.json()) as ChatResponse;
    return data.messages ?? [];
  } catch (error) {
    console.error('API call failed:', error);
    throw error;
  }
}

export async function checkHealth(): Promise<boolean> {
  const baseUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3002';

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const res = await fetch(`${baseUrl}/health`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    return res.ok;
  } catch (error) {
    console.error('Health check failed:', error);
    return false;
  }
}
