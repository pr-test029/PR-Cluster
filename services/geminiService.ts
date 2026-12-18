export const sendMessageToGemini = async (
  message: string,
  history: unknown[] = [],
  appContext: string = ''
) => {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      message,
      history,
      appContext
    })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.error || `Gemini API request failed (${response.status})`);
  }

  return response.json();
};
