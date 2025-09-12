import React, { useEffect, useRef, useState } from 'react';
import './chat.css';
import { ChatMessage } from '../types';
import { MessageBubble } from './MessageBubble';
// import { Calendar } from './Calendar';
import { postChat, BackendChatMessage, checkHealth } from '../api';

export const Chat: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: "👋 Hello! I'm your medical appointment assistant. I can help you check doctor availability and book appointments. How can I assist you today?",
      timestamp: Date.now(),
    },
  ]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isConnected, setIsConnected] = useState(true);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [showTyping, setShowTyping] = useState(false);
  // const [showCalendar, setShowCalendar] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [quickReplies, setQuickReplies] = useState<string[]>([]);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    // Restore messages and theme from localStorage
    try {
      const stored = localStorage.getItem('chat_messages');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) setMessages(parsed);
      }
      const storedTheme = localStorage.getItem('theme');
      if (storedTheme === 'dark') setDarkMode(true);
    } catch {}

    // Check backend connection on mount and periodically
    const checkConnection = async () => {
      if (!navigator.onLine) {
        setIsConnected(false);
        return;
      }
      const healthy = await checkHealth();
      setIsConnected(healthy);
    };

    checkConnection();
    const interval = setInterval(checkConnection, 30000); // Check every 30 seconds

    // Listen for online/offline events
    const handleOnline = () => {
      setIsOnline(true);
      checkConnection();
    };
    const handleOffline = () => {
      setIsOnline(false);
      setIsConnected(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      clearInterval(interval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    // Auto-scroll to bottom when new messages arrive
    if (listRef.current) {
      listRef.current.scrollTo({
        top: listRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
    try {
      localStorage.setItem('chat_messages', JSON.stringify(messages));
    } catch {}
  }, [messages, showTyping]);

  // Monitor scroll to toggle scroll-to-latest button
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const handler = () => {
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
      setShowScrollBtn(!nearBottom);
    };
    el.addEventListener('scroll', handler, { passive: true });
    handler();
    return () => el.removeEventListener('scroll', handler);
  }, []);

  function scrollToBottom() {
    const el = listRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }

  function toBackendHistory(msgs: ChatMessage[]): BackendChatMessage[] {
    return msgs
      .filter((m) => m.sender !== 'system')
      .map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        content: m.text,
      }));
  }

  function generateSmartFallback(userText: string): string {
    const text = userText.toLowerCase();

    if (
      text.includes('book') ||
      text.includes('schedule') ||
      text.includes('appointment')
    ) {
      return "I'd be happy to help you book an appointment! To get started, I'll need:\n\n• Your full name\n• Email address\n• Preferred doctor\n• Desired date (YYYY-MM-DD format)\n• Preferred time\n\nWhich doctor would you like to see?";
    }

    if (
      text.includes('available') ||
      text.includes('availability') ||
      text.includes('free') ||
      text.includes('open')
    ) {
      return 'I can check doctor availability for you! Please let me know:\n\n• Which doctor you\'d like to see\n• Your preferred date (in YYYY-MM-DD format)\n\nFor example: "Check availability for Dr. Smith on 2024-03-15"';
    }

    if (
      text.includes('cancel') ||
      text.includes('reschedule') ||
      text.includes('change')
    ) {
      return 'For appointment changes or cancellations, please contact our office directly at (555) 123-4567 or email appointments@clinic.com with your appointment reference number.';
    }

    if (
      text.includes('help') ||
      text.includes('what') ||
      text.includes('how')
    ) {
      return 'I can help you with:\n\n✅ Checking doctor availability\n✅ Booking new appointments\n✅ Finding available time slots\n\nJust tell me what you need, like "I want to book an appointment with Dr. Smith" or "Check availability for tomorrow"';
    }

    return "I'm here to help with medical appointments! I can check doctor availability and book appointments for you. What would you like to do today?";
  }

  function suggestReplies(lastAssistant?: string): string[] {
    if (!lastAssistant) return [];
    const t = lastAssistant.toLowerCase();
    const replies = new Set<string>();
    if (t.includes('doctor availability') || t.includes('available times')) {
      replies.add('Check availability for Dr. Smith tomorrow');
      replies.add('Check availability for Dr. Johnson next week');
    }
    if (t.includes('which doctor') || t.includes('which time')) {
      replies.add('Book appointment with Dr. Smith');
      replies.add('Show times for Dr. Brown on Friday');
    }
    if (t.includes('help') || t.endsWith('?')) {
      replies.add('I want to book an appointment');
      replies.add('What doctors are available?');
    }
    if (replies.size === 0 && t.length < 140) {
      replies.add('Book appointment');
      replies.add('Check availability');
    }
    return Array.from(replies).slice(0, 4);
  }

  async function onSend(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || isSending) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      sender: 'user',
      text,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsSending(true);
    setShowTyping(true);

    try {
      const backendMessages = await postChat(text, toBackendHistory(messages));
      setIsConnected(true);
      setShowTyping(false);

      const replies: ChatMessage[] = backendMessages.map((bm) => ({
        id: crypto.randomUUID(),
        sender: bm.role === 'user' ? 'user' : 'assistant',
        text: bm.content,
        timestamp: Date.now(),
      }));

      if (replies.length > 0) {
        setMessages((prev) => {
          const next = [...prev, ...replies];
          const lastAssistant = [...replies]
            .reverse()
            .find((r) => r.sender === 'assistant');
          setQuickReplies(suggestReplies(lastAssistant?.text));
          return next;
        });
      } else {
        setQuickReplies([]);
      }
    } catch (error) {
      console.error('Chat error:', error);
      setIsConnected(false);

      setShowTyping(false);
      let errorMessage = generateSmartFallback(text);

      // Add specific error context if available
      if (error instanceof Error) {
        if (error.message.includes('timed out')) {
          errorMessage = '⏱️ The request timed out. ' + errorMessage;
        } else if (error.message.includes('multiple attempts')) {
          errorMessage = '🔄 Connection issues detected. ' + errorMessage;
        }
      }

      const fallbackReply: ChatMessage = {
        id: crypto.randomUUID(),
        sender: 'assistant',
        text: errorMessage,
        timestamp: Date.now(),
      };
      setMessages((prev) => {
        const next = [...prev, fallbackReply];
        setQuickReplies(suggestReplies(errorMessage));
        return next;
      });
    } finally {
      setIsSending(false);
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      // We can trigger the form's submit handler programmatically
      // or call onSend directly, but let's ensure the form is the single source of truth for submission.
      e.currentTarget.form?.requestSubmit();
    }
  };

  return (
    <div className={`chat-root ${darkMode ? 'dark' : ''}`}>
      <div
        className="chat-shell"
        role="application"
        aria-label="Medical appointment chat assistant"
      >
        <header className="chat-shell__header" role="banner">
          <div className="chat-shell__title">Chat Assistant</div>
          <div className="chat-shell__actions">
            <div
              className={`status-dot ${isOnline && isConnected ? 'on' : 'off'}`}
            ></div>
            <span className="status-label">
              {!isOnline ? 'Offline' : isConnected ? 'Online' : 'Server down'}
            </span>
            <button
              type="button"
              className="icon-btn"
              aria-label="Toggle theme"
              onClick={() => setDarkMode((v) => !v)}
            >
              {darkMode ? '🌙' : '☀️'}
            </button>
          </div>
        </header>
        <div
          ref={listRef}
          className="chat-shell__messages"
          role="log"
          aria-live="polite"
          aria-label="Conversation messages"
          aria-relevant="additions"
        >
          {messages.map((m, idx) => {
            const prev = messages[idx - 1];
            const next = messages[idx + 1];
            const showDate =
              !prev ||
              new Date(prev.timestamp).toDateString() !==
                new Date(m.timestamp).toDateString();
            const samePrev = prev && prev.sender === m.sender;
            const sameNext = next && next.sender === m.sender;
            let position: 'single' | 'first' | 'middle' | 'last' = 'single';
            if (samePrev && sameNext) position = 'middle';
            else if (!samePrev && sameNext) position = 'first';
            else if (samePrev && !sameNext) position = 'last';

            return (
              <React.Fragment key={m.id}>
                {showDate && (
                  <div className="date-separator">
                    <span>
                      {new Date(m.timestamp).toLocaleDateString(undefined, {
                        dateStyle: 'long',
                      })}
                    </span>
                  </div>
                )}
                <MessageBubble message={m} position={position} />
              </React.Fragment>
            );
          })}
          {showTyping && (
            <div className="typing-row">
              <div className="typing-chip">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          )}
          {quickReplies.length > 0 && (
            <div
              className="quick-replies"
              role="group"
              aria-label="Suggested replies"
            >
              {quickReplies.map((qr) => (
                <button
                  key={qr}
                  type="button"
                  className="qr-btn"
                  onClick={() => {
                    if (isSending) return;
                    setInput(qr);
                    setQuickReplies([]);
                    // Auto send
                    setTimeout(() => {
                      if (inputRef.current) {
                        inputRef.current.focus();
                        inputRef.current.form?.requestSubmit();
                      }
                    }, 10);
                  }}
                >
                  {qr}
                </button>
              ))}
            </div>
          )}
        </div>
        {showScrollBtn && (
          <button
            type="button"
            className="scroll-latest-btn"
            aria-label="Scroll to latest messages"
            onClick={scrollToBottom}
          >
            ↓
          </button>
        )}
        <form
          onSubmit={onSend}
          className="chat-shell__input-bar"
          aria-label="Message composer"
        >
          <div className="input-wrap">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Type a message"
              disabled={isSending}
              maxLength={1000}
              aria-label="Type your message"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              className="send-btn"
              aria-label={isSending ? 'Sending message' : 'Send message'}
            >
              {isSending ? (
                <div className="mini-spinner" />
              ) : (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <line x1="22" y1="2" x2="11" y2="13"></line>
                  <polygon points="22,2 15,22 11,13 2,9"></polygon>
                </svg>
              )}
            </button>
          </div>
          {!isConnected && (
            <div className="offline-banner">
              Working in offline assistant mode
            </div>
          )}
        </form>
        <footer className="chat-shell__footer" role="contentinfo">
          Powered by Abhishek ❤️
        </footer>
      </div>
    </div>
  );
};
