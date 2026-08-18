"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { MessageSquare, Loader2 } from 'lucide-react';
import './page.css';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const router = useRouter();

  // Load theme on mount
  useEffect(() => {
    const savedTheme = localStorage.getItem('chat-theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) return;

    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        setErrorMsg(data.error || 'Login failed');
      } else if (data && data.id) {
        localStorage.setItem('chat-user', JSON.stringify(data));
        router.push('/');
      }
    } catch (err) {
      console.error('Failed to login:', err);
      setErrorMsg('Network error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="login-container">
      <div className="login-card glass-panel">
        <div className="login-header">
          <div className="logo-container bg-gradient-1">
            <MessageSquare size={32} color="white" />
          </div>
          <h2>Welcome to Connection</h2>
          <p>Login or Register with a unique username</p>
        </div>

        <form onSubmit={handleLogin} className="login-form">
          {errorMsg && <div className="error-message" style={{ color: '#ff4d4f', fontSize: '0.9rem', textAlign: 'center', marginBottom: '10px' }}>{errorMsg}</div>}
          <input
            type="text"
            placeholder="Username (e.g. Spiderman)"
            className="glass-input login-input"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            autoFocus
          />
          <input
            type="password"
            placeholder="Password"
            className="glass-input login-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button type="submit" className="glass-button login-button" disabled={isLoading || !username.trim() || !password.trim()}>
            {isLoading ? <Loader2 className="animate-spin" size={20} /> : 'Start Chatting'}
          </button>
        </form>
      </div>
    </main>
  );
}
