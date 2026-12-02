import React, { useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
}

export const HelpChatbot: React.FC = () => {
  const { lang, setRoute } = useApp();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      text:
        lang === 'sw'
          ? 'Hujambo! Mimi ni Msaidizi wa Mwongozo wa ACC. Uliza kuhusu jinsi ya kuwasilisha malalamiko, muda wa kushughulikia kesi, au faragha ya data.'
          : 'Hello! I am the ACC Help Assistant. Ask about filing a complaint, processing timelines, or privacy safeguards. I cannot give legal advice or predict outcomes.',
    },
  ]);

  const sendMessage = async (textOverride?: string) => {
    const query = (textOverride ?? input).trim();
    if (!query || loading) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: query }]);
    setLoading(true);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, lang }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.reply || 'I could not retrieve an answer right now. Please check the Knowledge Centre.',
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'Network error contacting the ACC Help Assistant. Please visit the Knowledge Centre.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts =
    lang === 'sw'
      ? ['Muda wa kesi ni siku ngapi?', 'Je, ACC hugharimu pesa?', 'Wakili amezuia pesa za ardhi']
      : ['How long does intake take?', 'Does filing cost anything?', 'Advocate withheld land funds'];

  return (
    <div className="fixed bottom-5 right-5 z-40 no-print">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-2.5 px-4 py-3 bg-[#0B2447] text-white border border-[#C9A227]/60 rounded-lg shadow-lg hover:bg-[#123262] transition-colors text-sm font-medium whitespace-nowrap"
          aria-label="Open ACC Help Assistant"
        >
          <MessageSquare className="w-4 h-4 text-[#C9A227]" />
          <span>{lang === 'sw' ? 'Uliza ACC' : 'ACC Help Assistant'}</span>
        </button>
      ) : (
        <div
          role="dialog"
          aria-label="ACC Help Assistant"
          className="w-[340px] sm:w-[380px] bg-white dark:bg-[#0D1E36] border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[500px]"
        >
          <div className="px-4 py-3 bg-[#0B2447] text-white flex items-center justify-between border-b border-[#C9A227]/40">
            <div>
              <div className="text-sm font-semibold">
                {lang === 'sw' ? 'Msaidizi wa ACC (RAG)' : 'ACC Help Assistant'}
              </div>
              <div className="text-[11px] text-slate-300">
                {lang === 'sw' ? 'Hujibu kutoka mwongozo rasmi pekee' : 'Grounded in ACC FAQ · No legal advice'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close help assistant"
              className="p-1.5 text-slate-300 hover:text-white rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#F8F7F4] dark:bg-[#071426]">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`p-3 rounded-md text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#0B2447] text-white ml-8'
                    : 'bg-white dark:bg-[#0D1E36] text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 mr-4'
                }`}
              >
                {m.text}
              </div>
            ))}
            {loading && (
              <div className="text-xs text-slate-500 px-2">
                {lang === 'sw' ? 'Inatafuta mwongozo...' : 'Searching ACC guidance...'}
              </div>
            )}
          </div>

          <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1E36] flex flex-wrap gap-1.5">
            {quickPrompts.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => sendMessage(qp)}
                className="text-[11px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {qp}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-2.5 border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1E36] flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={lang === 'sw' ? 'Andika swali lako...' : 'Ask a procedural question...'}
              className="flex-1 px-3 py-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071426] text-slate-900 dark:text-white focus:outline-none focus:border-[#0B2447]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send question"
              className="p-2 bg-[#0B2447] text-white rounded hover:bg-[#123262] disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

          <div className="px-3 py-1.5 bg-slate-50 dark:bg-[#09182E] border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
            <span>{lang === 'sw' ? 'Unahitaji msaada zaidi?' : 'Need case-specific help?'}</span>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setRoute('knowledge');
              }}
              className="font-medium text-[#0B2447] dark:text-[#C9A227] hover:underline"
            >
              {lang === 'sw' ? 'Kituo cha Maarifa' : 'Knowledge Centre'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
