"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { MessageCircle, X, Send, Bot, Sparkles } from "lucide-react";

type Message = { id: string; text: string; sender: "user" | "bot"; timestamp: Date };

const initialMessages: Message[] = [
  { id: "1", text: "Hi! 👋 Welcome to EWA Logistics. How can I help you today?", sender: "bot", timestamp: new Date() },
];

const botResponses = [
  "Thanks for reaching out! Our team will assist you shortly.",
  "You can track your order in real-time from the Dashboard.",
  "We offer secure escrow payments for all transactions.",
  "Would you like to speak with a human agent?",
  "Our delivery fleet operates 24/7 across Nigeria.",
  "You can become a verified supplier in under 48 hours.",
];

export default function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isTyping]);

  const handleSend = () => {
    if (!input.trim()) return;
    
    const userMsg: Message = { id: Date.now().toString(), text: input, sender: "user", timestamp: new Date() };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsTyping(true);

    setTimeout(() => {
      const randomResponse = botResponses[Math.floor(Math.random() * botResponses.length)];
      setMessages(prev => [...prev, { id: (Date.now() + 1).toString(), text: randomResponse, sender: "bot", timestamp: new Date() }]);
      setIsTyping(false);
    }, 1200 + Math.random() * 800);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <>
      {/* 💬 Chat Button — STAYS AT THE VERY BOTTOM (bottom-6) */}
      <motion.button
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(!isOpen)}
        className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-5 py-4 bg-gradient-to-r from-orange-500 to-red-500 text-white rounded-full shadow-2xl shadow-orange-500/40 hover:shadow-orange-500/60 transition-all cursor-pointer group border-2 border-white/20"
        aria-label={isOpen ? "Close chat" : "Open chat"}
      >
        <AnimatePresence mode="wait">
          <motion.div 
            key={isOpen ? "close" : "open"} 
            initial={{ scale: 0, rotate: -90 }} 
            animate={{ scale: 1, rotate: 0 }} 
            exit={{ scale: 0, rotate: 90 }}
            transition={{ duration: 0.2 }}
            className="flex items-center justify-center"
          >
            {isOpen ? <X size={22} strokeWidth={2.5} /> : <MessageCircle size={22} strokeWidth={2.5} />}
          </motion.div>
        </AnimatePresence>
        
        <span className="hidden group-hover:inline-block text-sm font-bold whitespace-nowrap overflow-hidden transition-all">
          Chat with us
        </span>

        {!isOpen && (
          <motion.span 
            className="absolute inset-0 rounded-full bg-orange-500/40"
            animate={{ scale: [1, 1.6], opacity: [0.5, 0] }}
            transition={{ repeat: Infinity, duration: 2 }}
          />
        )}
      </motion.button>

      {/* 📱 Chat Panel — OPENS HIGH (bottom-44) so it sits ABOVE the cart, never covering it */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="fixed bottom-44 right-6 z-40 w-80 md:w-96 h-[480px] max-h-[70vh] glass rounded-2xl shadow-2xl border border-border flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="p-4 border-b border-border bg-gradient-to-r from-orange-500/10 to-red-500/5 flex items-center gap-3">
              <div className="p-2 bg-orange-500/20 rounded-full relative">
                <Bot className="w-5 h-5 text-orange-500" />
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-green-500 rounded-full border-2 border-background" />
              </div>
              <div>
                <h3 className="font-bold text-sm flex items-center gap-1.5">
                  EWA Support <Sparkles className="w-3.5 h-3.5 text-yellow-500" />
                </h3>
                <p className="text-xs text-muted-foreground">Typically replies instantly</p>
              </div>
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar bg-muted/20">
              {messages.map((msg) => (
                <motion.div 
                  key={msg.id} 
                  initial={{ opacity: 0, y: 10 }} 
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                    msg.sender === "user" 
                      ? "bg-orange-500 text-white rounded-br-none font-medium" 
                      : "bg-background text-foreground border border-border rounded-bl-none"
                  }`}>
                    {msg.text}
                  </div>
                </motion.div>
              ))}
              
              {isTyping && (
                <div className="flex justify-start">
                  <div className="bg-background border border-border px-4 py-3 rounded-2xl rounded-bl-none flex items-center gap-1.5">
                    {[0, 0.15, 0.3].map((delay, i) => (
                      <motion.div 
                        key={i}
                        animate={{ y: [0, -5, 0] }} 
                        transition={{ repeat: Infinity, duration: 0.6, delay }}
                        className="w-1.5 h-1.5 bg-muted-foreground rounded-full"
                      />
                    ))}
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input Area */}
            <div className="p-3 border-t border-border bg-background/80 backdrop-blur-md">
              <div className="flex items-center gap-2 bg-muted/50 rounded-full px-4 py-2 border border-border focus-within:ring-2 ring-orange-500/50 transition-all">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a message..."
                  className="flex-1 bg-transparent outline-none text-sm placeholder:text-muted-foreground"
                />
                <button 
                  onClick={handleSend} 
                  disabled={!input.trim()} 
                  className="p-2 bg-orange-500 text-white rounded-full hover:bg-orange-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Send size={16} />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}