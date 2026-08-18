"use client";

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { MessageSquare, Users, Settings, LogOut, Send, Search, Loader2, Music, Plus, Phone, Video, X, Play, Pause, ArrowLeft } from 'lucide-react';
import { pusherClient } from '@/lib/pusherClient';
import './page.css';

export default function Home() {
  const router = useRouter();
  
  const [user, setUser] = useState(null);
  const [theme, setTheme] = useState('dark');
  
  // Navigation
  const [activeTab, setActiveTab] = useState('chats'); // 'chats' | 'status'
  
  // Data State
  const [contacts, setContacts] = useState([]);
  const [groups, setGroups] = useState([]);
  const [statuses, setStatuses] = useState([]);
  
  // Active Chat State
  const [activeContact, setActiveContact] = useState(null);
  const [activeGroup, setActiveGroup] = useState(null);
  const [conversationId, setConversationId] = useState(null);
  
  const [unreadCounts, setUnreadCounts] = useState({});
  const activeContactRef = useRef(null);
  const activeGroupRef = useRef(null);
  const activeTabRef = useRef(activeTab);

  useEffect(() => {
    activeContactRef.current = activeContact;
  }, [activeContact]);

  useEffect(() => {
    activeGroupRef.current = activeGroup;
  }, [activeGroup]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);
  
  // UI State
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  
  // Modals
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [selectedUsers, setSelectedUsers] = useState([]);
  
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [statusSong, setStatusSong] = useState('');
  const [songSearchQuery, setSongSearchQuery] = useState('');
  const [songSearchResults, setSongSearchResults] = useState([]);
  const [isSearchingSongs, setIsSearchingSongs] = useState(false);
  
  // Audio Player State
  const [playingStatusId, setPlayingStatusId] = useState(null);
  const audioRef = useRef(null);

  const togglePlay = (statusId, url) => {
    if (playingStatusId === statusId) {
      if (audioRef.current) audioRef.current.pause();
      setPlayingStatusId(null);
    } else {
      if (audioRef.current) audioRef.current.pause();
      audioRef.current = new Audio(url);
      audioRef.current.play();
      setPlayingStatusId(statusId);
      audioRef.current.onended = () => setPlayingStatusId(null);
    }
  };

  useEffect(() => {
    if (!songSearchQuery.trim()) {
      setSongSearchResults([]);
      return;
    }
    
    const delayDebounce = setTimeout(async () => {
      setIsSearchingSongs(true);
      try {
        const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(songSearchQuery)}&entity=song&limit=5`);
        const data = await res.json();
        setSongSearchResults(data.results || []);
      } catch (err) {
        console.error("Song search failed", err);
      } finally {
        setIsSearchingSongs(false);
      }
    }, 500);

    return () => clearTimeout(delayDebounce);
  }, [songSearchQuery]);
  
  // WebRTC Call State
  const [callState, setCallState] = useState({ isCalling: false, incoming: false, caller: null, stream: null, remoteStream: null });
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const peerConnection = useRef(null);
  
  const messagesEndRef = useRef(null);

  // --- INIT & SESSION ---
  useEffect(() => {
    const savedUser = localStorage.getItem('chat-user');
    if (!savedUser) {
      router.push('/login');
      return;
    }
    const parsedUser = JSON.parse(savedUser);
    setUser(parsedUser);
    
    const savedTheme = localStorage.getItem('chat-theme') || 'dark';
    setTheme(savedTheme);
    document.documentElement.setAttribute('data-theme', savedTheme);
    
    fetchData(parsedUser.id);
    const cleanupPusher = setupGlobalPusher(parsedUser.id);

    // Setup Ping interval for online status
    const pingInterval = setInterval(() => {
      fetch('/api/users/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: parsedUser.id }),
      }).catch(err => console.error('Ping failed:', err));
    }, 10000); // 10 seconds
    
    return () => {
      if (cleanupPusher) cleanupPusher();
      clearInterval(pingInterval);
    };
  }, [router]);

  const fetchData = async (myUserId) => {
    try {
      // Fetch Users
      const uRes = await fetch('/api/users');
      const uData = await uRes.json();
      const otherUsers = uData.filter(u => u.id !== myUserId);
      setContacts(otherUsers);
      
      // Fetch Groups
      const gRes = await fetch(`/api/groups?userId=${myUserId}`);
      const gData = await gRes.json();
      setGroups(gData);
      
      // Fetch Statuses
      const sRes = await fetch('/api/status');
      const sData = await sRes.json();
      setStatuses(sData);

      setIsLoading(false);
    } catch (err) {
      console.error("Failed to fetch data:", err);
      setIsLoading(false);
    }
  };

  const setupGlobalPusher = (myUserId) => {
    // Listen for new statuses
    const statusChannel = pusherClient.subscribe('status-updates');
    statusChannel.bind('new-status', (newStatus) => {
      setStatuses(prev => {
        if (prev.some(s => s.id === newStatus.id)) return prev;
        return [newStatus, ...prev];
      });
    });

    // Listen for incoming groups
    const userChannel = pusherClient.subscribe(`user-${myUserId}`);
    userChannel.bind('new-group', (newGroup) => {
      setGroups(prev => {
        if (prev.some(g => g.id === newGroup.id)) return prev;
        return [newGroup, ...prev];
      });
    });

    // Listen for new message notifications
    userChannel.bind('new-message-notification', (newMessage) => {
      const currentContactId = activeContactRef.current?.id;
      const currentGroupId = activeGroupRef.current?.id;
      const isChatsTab = activeTabRef.current === 'chats';
      const isGroupsTab = activeTabRef.current === 'groups';
      
      const isForCurrentContact = isChatsTab && !newMessage.groupId && currentContactId && (newMessage.userId === currentContactId || (newMessage.conversationId && newMessage.conversationId.includes(currentContactId)));
      const isForCurrentGroup = isGroupsTab && newMessage.groupId && newMessage.groupId === currentGroupId;

      if (!isForCurrentContact && !isForCurrentGroup) {
        const key = newMessage.groupId || newMessage.userId;
        setUnreadCounts(prev => ({ ...prev, [key]: (prev[key] || 0) + 1 }));
        
        // Play notification sound
        try {
          const audio = new Audio('/notification.mp3');
          // If file doesn't exist, we fallback to a default beep or ignore
          audio.play().catch(e => console.log('Audio play failed (maybe no interaction yet)', e));
        } catch (e) {}
      }
    });

    // Listen for WebRTC signals
    userChannel.bind('webrtc-signal', handleWebRTCSignal);

    return () => {
      pusherClient.unsubscribe('status-updates');
      pusherClient.unsubscribe(`user-${myUserId}`);
    };
  };

  // --- SELECTION ---
  const selectContact = (contact) => {
    setActiveGroup(null);
    setActiveContact(contact);
    setUnreadCounts(prev => ({ ...prev, [contact.id]: 0 }));
    if (user && contact) {
      setConversationId([user.id, contact.id].sort().join('-'));
    }
  };

  const selectGroup = (group) => {
    setActiveContact(null);
    setActiveGroup(group);
    setUnreadCounts(prev => ({ ...prev, [group.id]: 0 }));
    setConversationId(null);
  };

  // --- MESSAGING ---
  useEffect(() => {
    if (!activeContact && !activeGroup) return;
    
    const targetId = activeGroup ? activeGroup.id : conversationId;
    const isGroup = !!activeGroup;
    const queryParam = isGroup ? `groupId=${targetId}` : `conversationId=${targetId}`;
    
    const fetchMessages = async () => {
      try {
        const res = await fetch(`/api/messages?${queryParam}`);
        const data = await res.json();
        setMessages(data);
      } catch (err) {
        console.error("Failed to fetch messages:", err);
      }
    };
    
    fetchMessages();

    const channelName = isGroup ? `group-${targetId}` : `conversation-${targetId}`;
    const pusherChannel = pusherClient.subscribe(channelName);
    
    pusherChannel.bind('new-message', (newMessage) => {
      setMessages((prev) => {
        if (prev.some(m => m.id === newMessage.id)) return prev;
        return [...prev, newMessage];
      });
    });

    return () => {
      pusherClient.unsubscribe(channelName);
    };
  }, [activeContact, activeGroup, conversationId]);

  const sendMessage = async (e) => {
    e?.preventDefault();
    if (!inputValue.trim() || !user || (!activeContact && !activeGroup)) return;

    const newMsgContent = inputValue.trim();
    setInputValue('');

    const optimisticId = crypto.randomUUID();
    const isGroup = !!activeGroup;

    const optimisticMessage = {
      id: optimisticId,
      content: newMsgContent,
      userId: user.id,
      conversationId: isGroup ? null : conversationId,
      groupId: isGroup ? activeGroup.id : null,
      user: user,
      createdAt: new Date().toISOString(),
    };
    setMessages(prev => [...prev, optimisticMessage]);

    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: optimisticId,
          content: newMsgContent,
          userId: user.id,
          conversationId: isGroup ? null : conversationId,
          groupId: isGroup ? activeGroup.id : null,
        })
      });
      const data = await res.json();
      setMessages(prev => prev.map(m => m.id === optimisticId ? data : m));
    } catch (err) {
      console.error("Failed to send message:", err);
    }
  };

  // --- GROUPS ---
  const handleCreateGroup = async () => {
    if (!newGroupName.trim() || selectedUsers.length === 0) return;
    try {
      const res = await fetch('/api/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newGroupName,
          userIds: selectedUsers,
          creatorId: user.id
        })
      });
      const data = await res.json();
      setShowGroupModal(false);
      setNewGroupName('');
      setSelectedUsers([]);
      selectGroup(data);
    } catch (err) {
      console.error("Failed to create group", err);
    }
  };

  // --- STATUS NOTES ---
  const handlePostStatus = async () => {
    if (!statusText.trim()) return;
    try {
      await fetch('/api/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: statusText,
          songName: statusSong || null,
          userId: user.id
        })
      });
      setShowStatusModal(false);
      setStatusText('');
      setStatusSong('');
    } catch (err) {
      console.error("Failed to post status", err);
    }
  };

  // --- WEBRTC VIDEO CALLING ---
  const rtcConfig = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

  const startCall = async (isVideo) => {
    if (!activeContact) return;
    
    setCallState({ isCalling: true, incoming: false, caller: activeContact, stream: null, remoteStream: null });
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: isVideo, audio: true });
      setCallState(prev => ({ ...prev, stream }));
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      peerConnection.current = new RTCPeerConnection(rtcConfig);
      stream.getTracks().forEach(track => peerConnection.current.addTrack(track, stream));

      peerConnection.current.ontrack = (event) => {
        setCallState(prev => ({ ...prev, remoteStream: event.streams[0] }));
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = event.streams[0];
      };

      peerConnection.current.onicecandidate = (event) => {
        if (event.candidate) {
          signalTarget(activeContact.id, 'ice-candidate', event.candidate);
        }
      };

      const offer = await peerConnection.current.createOffer();
      await peerConnection.current.setLocalDescription(offer);

      signalTarget(activeContact.id, 'offer', offer);
    } catch (err) {
      console.error("Error accessing media devices.", err);
      endCall();
    }
  };

  const handleWebRTCSignal = async (signal) => {
    const { type, data, callerId, callerName } = signal;

    if (type === 'offer') {
      setCallState({ isCalling: true, incoming: true, caller: { id: callerId, name: callerName }, stream: null, remoteStream: null });
      peerConnection.current = new RTCPeerConnection(rtcConfig);
      
      peerConnection.current.ontrack = (event) => {
        setCallState(prev => ({ ...prev, remoteStream: event.streams[0] }));
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = event.streams[0];
      };

      peerConnection.current.onicecandidate = (event) => {
        if (event.candidate) {
          signalTarget(callerId, 'ice-candidate', event.candidate);
        }
      };

      await peerConnection.current.setRemoteDescription(new RTCSessionDescription(data));
    } 
    else if (type === 'answer' && peerConnection.current) {
      await peerConnection.current.setRemoteDescription(new RTCSessionDescription(data));
    }
    else if (type === 'ice-candidate' && peerConnection.current) {
      await peerConnection.current.addIceCandidate(new RTCIceCandidate(data));
    }
    else if (type === 'end') {
      endCall(false);
    }
  };

  const answerCall = async () => {
    if (!callState.caller) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setCallState(prev => ({ ...prev, incoming: false, stream }));
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      stream.getTracks().forEach(track => peerConnection.current.addTrack(track, stream));

      const answer = await peerConnection.current.createAnswer();
      await peerConnection.current.setLocalDescription(answer);

      signalTarget(callState.caller.id, 'answer', answer);
    } catch (err) {
      console.error("Error answering call", err);
      endCall();
    }
  };

  const signalTarget = async (targetUserId, type, data) => {
    await fetch('/api/call', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUserId, type, data, callerId: user.id, callerName: user.name })
    });
  };

  const endCall = (notify = true) => {
    if (peerConnection.current) {
      peerConnection.current.close();
      peerConnection.current = null;
    }
    if (callState.stream) {
      callState.stream.getTracks().forEach(track => track.stop());
    }
    if (notify && callState.caller) {
      signalTarget(callState.caller.id, 'end', {});
    }
    setCallState({ isCalling: false, incoming: false, caller: null, stream: null, remoteStream: null });
  };


  // --- UTILS ---
  const handleLogout = async () => {
    if (user) {
      try {
        await fetch('/api/users/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: user.id }),
        });
      } catch (err) {
        console.error('Logout failed:', err);
      }
    }
    localStorage.removeItem('chat-user');
    router.push('/login');
  };

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const handleThemeChange = (e) => {
    const newTheme = e.target.value;
    setTheme(newTheme);
    localStorage.setItem('chat-theme', newTheme);
    document.documentElement.setAttribute('data-theme', newTheme);
  };

  // Filtering
  const filteredContacts = contacts.filter(c => c.name.toLowerCase().includes(searchQuery.toLowerCase()));
  const filteredGroups = groups.filter(g => g.name.toLowerCase().includes(searchQuery.toLowerCase()));

  if (isLoading || !user) {
    return (
      <div className="app-container" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Loader2 className="animate-spin" size={48} color="var(--accent-primary)" />
      </div>
    );
  }

  return (
    <main className={`app-container ${activeContact || activeGroup ? 'chat-active' : 'chat-inactive'}`}>
      {/* WhatsApp Web Style Left Rail */}
      <nav className="sidebar-rail glass-panel">
        <div className="rail-top">
            <button className={`rail-icon ${activeTab === 'chats' ? 'active' : ''}`} onClick={() => setActiveTab('chats')} title="Chats" style={{ position: 'relative' }}>
              <MessageSquare size={22} />
              {Object.keys(unreadCounts).some(id => !groups.find(g => g.id === id) && unreadCounts[id] > 0) && (
                <div className="unread-badge" style={{ position: 'absolute', top: -5, right: -5, width: 18, height: 18, fontSize: '0.65rem' }}>
                  {Object.keys(unreadCounts).filter(id => !groups.find(g => g.id === id)).reduce((acc, id) => acc + unreadCounts[id], 0)}
                </div>
              )}
            </button>
            <button className={`rail-icon ${activeTab === 'status' ? 'active' : ''}`} onClick={() => setActiveTab('status')} title="Status">
              <div style={{position: 'relative'}}>
                <div style={{width: 20, height: 20, border: '2px dashed currentColor', borderRadius: '50%', borderTopColor: 'transparent', transform: 'rotate(45deg)'}}></div>
              </div>
            </button>
            <button className={`rail-icon ${activeTab === 'groups' ? 'active' : ''}`} onClick={() => setActiveTab('groups')} title="Groups" style={{ position: 'relative' }}>
              <Users size={22} />
              {Object.keys(unreadCounts).some(id => groups.find(g => g.id === id) && unreadCounts[id] > 0) && (
                <div className="unread-badge" style={{ position: 'absolute', top: -5, right: -5, width: 18, height: 18, fontSize: '0.65rem' }}>
                  {Object.keys(unreadCounts).filter(id => groups.find(g => g.id === id)).reduce((acc, id) => acc + unreadCounts[id], 0)}
                </div>
              )}
            </button>
        </div>
        <div className="rail-bottom">
          <select 
            className="theme-select" 
            value={theme} 
            onChange={handleThemeChange} 
            title="Theme"
          >
            <option value="dark">🌙</option>
            <option value="light">☀️</option>
            <option value="spiderman">🕷️</option>
          </select>
          <button className="rail-icon" onClick={handleLogout} title="Logout">
            <LogOut size={20} />
          </button>
          <div className="avatar small bg-gradient-4" title={user.name}>
            {user.avatarUrl || user.name.charAt(0).toUpperCase()}
          </div>
        </div>
      </nav>

      {/* Secondary Sidebar (List Panel) */}
      <aside className="sidebar-content glass-panel">
        <div className="sidebar-header">
          <h2>
            {activeTab === 'chats' && 'Chats'}
            {activeTab === 'status' && 'Status'}
            {activeTab === 'groups' && 'Groups'}
          </h2>
          <div className="header-actions">
            {(activeTab === 'chats' || activeTab === 'groups') && (
              <button className="icon-button" onClick={() => setShowGroupModal(true)} title="New Group">
                <Plus size={20} />
              </button>
            )}
            {activeTab === 'status' && (
              <button className="icon-button" onClick={() => setShowStatusModal(true)} title="Post Note">
                <Plus size={20} />
              </button>
            )}
          </div>
        </div>

        {activeTab !== 'status' && (
          <div className="search-container">
            <Search size={16} className="search-icon" />
            <input 
              type="text" 
              placeholder="Search or start a new chat" 
              className="glass-input search-input" 
              value={searchQuery} 
              onChange={(e) => setSearchQuery(e.target.value)} 
            />
          </div>
        )}

        <div className="contact-list">
          {activeTab === 'chats' && (
            <>
              {filteredContacts.map(contact => (
                  <div 
                    key={contact.id} 
                    className={`contact-item ${activeContact?.id === contact.id ? 'active' : ''}`}
                    onClick={() => selectContact(contact)}
                  >
                    <div className="avatar bg-gradient-1">{contact.name.charAt(0).toUpperCase()}</div>
                    <div className="contact-info">
                      <h4>{contact.name}</h4>
                    </div>
                    {unreadCounts[contact.id] > 0 && (
                      <div className="unread-badge">{unreadCounts[contact.id]}</div>
                    )}
                  </div>
              ))}
            </>
          )}

          {activeTab === 'groups' && (
            <>
              {filteredGroups.map(group => (
                  <div 
                    key={group.id} 
                    className={`contact-item ${activeGroup?.id === group.id ? 'active' : ''}`}
                    onClick={() => selectGroup(group)}
                  >
                    <div className="avatar bg-gradient-3">
                      <Users size={24} />
                    </div>
                    <div className="contact-info">
                      <h4>{group.name}</h4>
                      <p>{group.users?.length || 0} members</p>
                    </div>
                    {unreadCounts[group.id] > 0 && (
                      <div className="unread-badge">{unreadCounts[group.id]}</div>
                    )}
                  </div>
              ))}
            </>
          )}

          {activeTab === 'status' && (
            <div className="status-grid">
              {(() => {
                const myLatestStatus = statuses.find(s => s.userId === user.id);
                
                const otherUsersMap = new Map();
                statuses.forEach(s => {
                  if (s.userId !== user.id && !otherUsersMap.has(s.userId)) {
                    otherUsersMap.set(s.userId, s);
                  }
                });
                const otherStatuses = Array.from(otherUsersMap.values());

                let mySongName = myLatestStatus?.songName;
                let mySongUrl = null;
                if (mySongName && mySongName.includes('|')) {
                  const parts = myLatestStatus.songName.split('|');
                  mySongName = parts[0];
                  mySongUrl = parts[1];
                }

                return (
                  <>
                    <div className="note-container" onClick={() => setShowStatusModal(true)}>
                      <div className="note-bubble highlight-bubble">
                        <p>{myLatestStatus ? myLatestStatus.content : "Share a thought..."}</p>
                        {mySongName && (
                          <div className="note-song" onClick={(e) => { e.stopPropagation(); mySongUrl && togglePlay(myLatestStatus.id, mySongUrl); }}>
                            {playingStatusId === myLatestStatus.id ? <Pause size={10}/> : <Music size={10} />}
                            <span>{mySongName}</span>
                          </div>
                        )}
                      </div>
                      <div className="avatar-section">
                        <div className="avatar bg-gradient-4">
                          {user.name.charAt(0).toUpperCase()}
                          <div className="add-status-badge"><Plus size={10} color="white" /></div>
                        </div>
                        <span className="note-username">Your Note</span>
                      </div>
                    </div>

                    {otherStatuses.map(status => {
                      let songName = status.songName;
                      let songUrl = null;
                      if (songName && songName.includes('|')) {
                        const parts = status.songName.split('|');
                        songName = parts[0];
                        songUrl = parts[1];
                      }

                      return (
                        <div key={status.id} className="note-container">
                          <div className="note-bubble">
                            <p>{status.content}</p>
                            {songName && (
                              <div className="note-song" onClick={(e) => { e.stopPropagation(); songUrl && togglePlay(status.id, songUrl); }}>
                                {playingStatusId === status.id ? <Pause size={10}/> : <Music size={10} />}
                                <span>{songName}</span>
                              </div>
                            )}
                          </div>
                          <div className="avatar-section">
                            <div className="avatar bg-gradient-1">{status.user.name.charAt(0).toUpperCase()}</div>
                            <span className="note-username">{status.user.name}</span>
                          </div>
                        </div>
                      );
                    })}
                  </>
                );
              })()}
            </div>
          )}
        </div>
      </aside>

      {/* Main Chat Window */}
      <section className="chat-window glass-panel">
        <header className="chat-header">
          <button className="mobile-back-button glass-button icon-button" onClick={() => { setActiveContact(null); setActiveGroup(null); }}>
            <ArrowLeft size={20} />
          </button>
          
          {activeGroup ? (
             <div className="chat-title">
               <div className="avatar bg-gradient-3"><Users size={20} color="white" /></div>
               <div><h3>{activeGroup.name}</h3><span className="status">{activeGroup.users?.length} members</span></div>
             </div>
          ) : activeContact ? (
            <div className="chat-title">
              <div className="avatar bg-gradient-1">{activeContact.avatarUrl || activeContact.name.charAt(0).toUpperCase()}</div>
              <div><h3>{activeContact.name}</h3><span className="status">Online</span></div>
            </div>
          ) : (
            <div className="chat-title"><h3>Select a chat</h3></div>
          )}

          {activeContact && (
            <div className="call-actions">
              <button className="glass-button icon-button" onClick={() => startCall(false)}><Phone size={18} /></button>
              <button className="glass-button icon-button" onClick={() => startCall(true)}><Video size={18} /></button>
            </div>
          )}
        </header>

        <div className="messages-area">
          {(!activeContact && !activeGroup) ? (
            <div className="empty-state">Select a contact or group to start chatting</div>
          ) : messages.length === 0 ? (
             <div className="empty-state">No messages yet. Say hello!</div>
          ) : (
            messages.map((msg) => {
              const isSentByMe = msg.userId === user.id;
              const timeStr = new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
              
              return (
                <div key={msg.id} className={`message ${isSentByMe ? 'sent' : 'received'}`}>
                  {!isSentByMe && <div className="avatar small bg-gradient-2">{msg.user?.avatarUrl || msg.user?.name.charAt(0).toUpperCase()}</div>}
                  <div className="message-content">
                    {!isSentByMe && <span className="sender-name">{msg.user?.name}</span>}
                    <p>{msg.content}</p>
                    <span className="message-time">{timeStr}</span>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        <form className="chat-input-area" onSubmit={sendMessage}>
          <input 
            type="text" placeholder="Type a message..." className="glass-input message-input"
            value={inputValue} onChange={(e) => setInputValue(e.target.value)}
            disabled={!activeContact && !activeGroup}
          />
          <button type="submit" className="glass-button send-button" disabled={!inputValue.trim() || (!activeContact && !activeGroup)}>
            <Send size={20} />
          </button>
        </form>
      </section>

      {/* Group Modal */}
      {showGroupModal && (
        <div className="modal-overlay">
          <div className="modal glass-panel">
            <h3>Create New Group</h3>
            <input type="text" placeholder="Group Name" className="glass-input modal-input" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} />
            <div className="modal-users">
              {contacts.map(c => (
                <label key={c.id} className="user-checkbox">
                  <input type="checkbox" onChange={(e) => {
                    if (e.target.checked) setSelectedUsers([...selectedUsers, c.id]);
                    else setSelectedUsers(selectedUsers.filter(id => id !== c.id));
                  }} />
                  {c.name}
                </label>
              ))}
            </div>
            <div className="modal-actions">
              <button className="glass-button" onClick={() => setShowGroupModal(false)}>Cancel</button>
              <button className="glass-button primary" onClick={handleCreateGroup}>Create</button>
            </div>
          </div>
        </div>
      )}

      {/* Status Modal */}
      {showStatusModal && (
        <div className="modal-overlay">
          <div className="modal glass-panel" style={{overflow: 'visible'}}>
            <h3>Post a Note</h3>
            <input type="text" placeholder="What's on your mind?" className="glass-input modal-input" value={statusText} onChange={(e) => setStatusText(e.target.value)} maxLength={60} />
            
            <div className="song-search-container" style={{position: 'relative'}}>
              {statusSong ? (
                <div className="selected-song glass-input modal-input" style={{display:'flex', justifyContent:'space-between', alignItems: 'center'}}>
                  <span style={{fontSize: '0.9rem'}}>🎵 {statusSong.split('|')[0]}</span>
                  <button onClick={() => {setStatusSong(''); setSongSearchQuery('');}} style={{background:'transparent', border:'none', color:'var(--text-muted)', cursor:'pointer', display: 'flex', padding: 0}}><X size={16}/></button>
                </div>
              ) : (
                <>
                  <input 
                    type="text" 
                    placeholder="Search for a song..." 
                    className="glass-input modal-input" 
                    style={{width: '100%'}}
                    value={songSearchQuery} 
                    onChange={(e) => setSongSearchQuery(e.target.value)} 
                  />
                  {isSearchingSongs && <div style={{position:'absolute', right:'12px', top:'12px'}}><Loader2 className="animate-spin" size={16} /></div>}
                  
                  {songSearchResults.length > 0 && (
                    <div className="song-dropdown glass-panel" style={{position:'absolute', width:'100%', top:'100%', left:0, zIndex:10, maxHeight:'200px', overflowY:'auto', borderRadius:'12px', marginTop:'8px', padding: '8px 0'}}>
                      {songSearchResults.map((song) => (
                        <div 
                          key={song.trackId} 
                          className="song-result-item" 
                          style={{padding: '10px 16px', cursor: 'pointer', borderBottom:'1px solid var(--border-glass)'}}
                          onClick={() => {
                            setStatusSong(`${song.trackName} - ${song.artistName}|${song.previewUrl}`);
                            setSongSearchResults([]);
                          }}
                        >
                          <div style={{fontWeight:600, fontSize:'0.9rem'}}>{song.trackName}</div>
                          <div style={{fontSize:'0.75rem', color:'var(--text-muted)'}}>{song.artistName}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="modal-actions" style={{marginTop: 'auto'}}>
              <button className="glass-button" onClick={() => {setShowStatusModal(false); setStatusSong(''); setSongSearchQuery(''); setStatusText('');}}>Cancel</button>
              <button className="glass-button primary" onClick={handlePostStatus}>Post</button>
            </div>
          </div>
        </div>
      )}

      {/* Video Call UI Overlay */}
      {callState.isCalling && (
        <div className="call-overlay">
          <div className="call-container glass-panel">
            <h2>{callState.incoming ? `Incoming Call from ${callState.caller?.name}` : `Calling ${callState.caller?.name}...`}</h2>
            
            <div className="video-streams">
               <video ref={remoteVideoRef} autoPlay playsInline className="remote-video"></video>
               <video ref={localVideoRef} autoPlay playsInline muted className="local-video"></video>
            </div>

            <div className="call-controls">
              {callState.incoming ? (
                <>
                  <button className="call-btn accept" onClick={answerCall}><Phone size={24} color="white" /></button>
                  <button className="call-btn reject" onClick={() => endCall(true)}><X size={24} color="white" /></button>
                </>
              ) : (
                <button className="call-btn reject" onClick={() => endCall(true)}><Phone size={24} color="white" style={{transform: 'rotate(135deg)'}}/></button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
