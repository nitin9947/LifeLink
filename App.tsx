import React, { useEffect, useState, useRef } from 'react';
import { dbService, simDb, SEED_USERS } from './services/db';
import { translations, Language } from './utils/lang';
import { 
  UserProfile, 
  Emergency, 
  ChatMessage, 
  AppNotification, 
  AuditLog, 
  SystemSettings,
  UserRole,
  EmergencyCategory,
  EmergencyStatus
} from './types';
import LeafletMap from './components/LeafletMap';
import FirebaseConfigModal from './components/FirebaseConfigModal';

// Icons
import { 
  Activity, 
  ShieldAlert, 
  AlertTriangle, 
  Navigation, 
  Hospital, 
  Heart, 
  Users, 
  Settings, 
  Bell, 
  MessageSquare, 
  MapPin, 
  FileText, 
  Phone, 
  TrendingUp, 
  Radio, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  CornerDownRight, 
  Star, 
  Send, 
  Languages, 
  Eye, 
  Plus, 
  Check, 
  LogOut, 
  Volume2, 
  VolumeX,
  Sparkles,
  Zap,
  ChevronRight,
  Shield,
  ThumbsUp,
  FileBadge
} from 'lucide-react';

// Recharts components
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  Tooltip, 
  PieChart, 
  Pie, 
  Cell, 
  BarChart, 
  Bar, 
  Legend, 
  CartesianGrid 
} from 'recharts';

export default function App() {
  // --- LOCALIZATION & VISUAL SETTINGS ---
  const [lang, setLang] = useState<Language>('en');
  const t = translations[lang];
  const [darkTheme, setDarkTheme] = useState(true);

  // --- REACTIVE DATA STATES ---
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [emergencies, setEmergencies] = useState<Emergency[]>([]);
  const [activeEmergency, setActiveEmergency] = useState<Emergency | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [systemSettings, setSystemSettings] = useState<SystemSettings>({
    simulatedMuted: false,
    autoApproveUsers: false,
    radiusKm: 10,
    allowManualConfig: true
  });

  // --- UI TOGGLES ---
  const [activeTab, setActiveTab] = useState<'dash' | 'map' | 'analytics' | 'audit' | 'settings'>('dash');
  const [showNotifications, setShowNotifications] = useState(false);
  const [isPersonaSwitcherOpen, setIsPersonaSwitcherOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // --- REAL-TIME SIREN & RED ALERT STATE/REFS ---
  const sirenOsc1Ref = useRef<OscillatorNode | null>(null);
  const sirenOsc2Ref = useRef<OscillatorNode | null>(null);
  const sirenGainRef = useRef<GainNode | null>(null);
  const sirenIntervalRef = useRef<any>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const [mutedEmergencyIds, setMutedEmergencyIds] = useState<string[]>([]);
  const [activeSirenEmergency, setActiveSirenEmergency] = useState<Emergency | null>(null);

  const handleMuteAlert = (emId: string) => {
    setMutedEmergencyIds(prev => [...prev, emId]);
    if (sirenIntervalRef.current) {
      clearInterval(sirenIntervalRef.current);
      sirenIntervalRef.current = null;
    }
    try {
      sirenOsc1Ref.current?.stop();
      sirenOsc1Ref.current?.disconnect();
      sirenOsc2Ref.current?.stop();
      sirenOsc2Ref.current?.disconnect();
      sirenGainRef.current?.disconnect();
    } catch (e) {}
    sirenOsc1Ref.current = null;
    sirenOsc2Ref.current = null;
    sirenGainRef.current = null;
    setActiveSirenEmergency(null);
  };

  // --- FORM STATES ---
  const [sosCategory, setSosCategory] = useState<EmergencyCategory>('General');
  const [sosDescription, setSosDescription] = useState('');
  const [sosPhoto, setSosPhoto] = useState<File | null>(null);
  const [sosPhotoPreview, setSosPhotoPreview] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  // Registration form
  const [showRegister, setShowRegister] = useState(false);
  const [regEmail, setRegEmail] = useState('');
  const [regPass, setRegPass] = useState('');
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regRole, setRegRole] = useState<UserRole>('patient');
  const [regRoleField, setRegRoleField] = useState(''); // Plate, specialty, license
  const [regError, setRegError] = useState('');

  // Login form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');

  // Hospital management state
  const [hospitalBeds, setHospitalBeds] = useState({ total: 120, available: 18, icuAvailable: 4 });
  // Traffic override green corridor active route
  const [corridorActive, setCorridorActive] = useState(false);
  // Volunteer is active duty
  const [volunteerDuty, setVolunteerDuty] = useState(true);

  // Patient feedback & ratings
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);

  // Admin broadcast state
  const [broadcastMessage, setBroadcastMessage] = useState('');

  // Admin selected user for credential changes
  const [adminSelectedUserId, setAdminSelectedUserId] = useState<string>('');
  const [adminUsernameEdit, setAdminUsernameEdit] = useState<string>('');
  const [adminPasswordEdit, setAdminPasswordEdit] = useState<string>('');
  const [adminSaveMessage, setAdminSaveMessage] = useState<string>('');
  const [adminSaveError, setAdminSaveError] = useState<string>('');

  // Reactively populate credential fields when selected user changes
  useEffect(() => {
    if (adminSelectedUserId) {
      const found = allUsers.find(u => u.uid === adminSelectedUserId);
      if (found) {
        setAdminUsernameEdit(found.username || '');
        setAdminPasswordEdit(found.password || '');
      }
    } else if (currentUser) {
      setAdminSelectedUserId(currentUser.uid);
      setAdminUsernameEdit(currentUser.username || '');
      setAdminPasswordEdit(currentUser.password || '');
    }
  }, [adminSelectedUserId, allUsers, currentUser]);

  // Browser Geolocation track ref
  const [geoCoordinates, setGeoCoordinates] = useState<{ lat: number; lng: number } | null>(null);

  const endOfChatRef = useRef<HTMLDivElement>(null);

  // --- GEOLOCATION TRACKER ---
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setGeoCoordinates({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude
          });
        },
        (err) => {
          console.warn("Could not retrieve precise location, defaulting map position.", err);
          // Default to Surat location for simulation stability
          setGeoCoordinates({ lat: 21.1702, lng: 72.8311 });
        },
        { enableHighAccuracy: true, timeout: 15000 }
      );
    } else {
      setGeoCoordinates({ lat: 21.1702, lng: 72.8311 });
    }
  }, []);

  // --- RECONCILE THEMES ---
  useEffect(() => {
    if (darkTheme) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkTheme]);

  // --- REAL-TIME SIREN & RED ALERT EFFECT FOR NEW SOS ---
  useEffect(() => {
    if (!currentUser) {
      // Clear sirens if not logged in
      if (sirenIntervalRef.current) {
        clearInterval(sirenIntervalRef.current);
        sirenIntervalRef.current = null;
      }
      try {
        sirenOsc1Ref.current?.stop();
        sirenOsc1Ref.current?.disconnect();
        sirenOsc2Ref.current?.stop();
        sirenOsc2Ref.current?.disconnect();
        sirenGainRef.current?.disconnect();
      } catch (e) {}
      sirenOsc1Ref.current = null;
      sirenOsc2Ref.current = null;
      sirenGainRef.current = null;
      setActiveSirenEmergency(null);
      return;
    }

    // Find any active requested SOS (status 'requested') from patients (excluding muted ones)
    const activeRequested = emergencies.find(e => 
      e.status === 'requested' && 
      !mutedEmergencyIds.includes(e.id)
    );

    if (activeRequested) {
      setActiveSirenEmergency(activeRequested);
      
      // Start siren if not already running
      if (!sirenIntervalRef.current) {
        try {
          if (!audioCtxRef.current) {
            audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
          }
          if (audioCtxRef.current.state === 'suspended') {
            audioCtxRef.current.resume();
          }

          const ctx = audioCtxRef.current;
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const gain = ctx.createGain();

          osc1.type = 'sawtooth';
          osc2.type = 'sine';

          osc1.frequency.setValueAtTime(500, ctx.currentTime);
          osc2.frequency.setValueAtTime(500 * 1.5, ctx.currentTime);

          gain.gain.setValueAtTime(0.08, ctx.currentTime);

          osc1.connect(gain);
          osc2.connect(gain);
          gain.connect(ctx.destination);

          osc1.start();
          osc2.start();

          sirenOsc1Ref.current = osc1;
          sirenOsc2Ref.current = osc2;
          sirenGainRef.current = gain;

          let up = true;
          // Trigger a strong vibration burst on initial detection
          if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
            window.navigator.vibrate([600, 200, 600, 200, 800]);
          }

          sirenIntervalRef.current = setInterval(() => {
            const currentCtx = audioCtxRef.current;
            const currentOsc1 = sirenOsc1Ref.current;
            const currentOsc2 = sirenOsc2Ref.current;
            if (!currentCtx || !currentOsc1 || !currentOsc2) return;
            
            const t = currentCtx.currentTime;
            if (up) {
              currentOsc1.frequency.exponentialRampToValueAtTime(900, t + 0.4);
              currentOsc2.frequency.exponentialRampToValueAtTime(1350, t + 0.4);
            } else {
              currentOsc1.frequency.exponentialRampToValueAtTime(500, t + 0.4);
              currentOsc2.frequency.exponentialRampToValueAtTime(750, t + 0.4);
            }
            up = !up;

            // Physical, strong pulsing vibration loop
            if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
              window.navigator.vibrate([400, 100, 400]);
            }
          }, 500);
        } catch (err) {
          console.warn('AudioContext failed:', err);
        }
      }
    } else {
      // No active emergency requested, stop sirens
      if (sirenIntervalRef.current) {
        clearInterval(sirenIntervalRef.current);
        sirenIntervalRef.current = null;
      }
      try {
        sirenOsc1Ref.current?.stop();
        sirenOsc1Ref.current?.disconnect();
        sirenOsc2Ref.current?.stop();
        sirenOsc2Ref.current?.disconnect();
        sirenGainRef.current?.disconnect();
      } catch (e) {}
      sirenOsc1Ref.current = null;
      sirenOsc2Ref.current = null;
      sirenGainRef.current = null;
      setActiveSirenEmergency(null);
    }

    return () => {};
  }, [emergencies, mutedEmergencyIds, currentUser]);

  // --- FIREBASE / SIM RECONCILE EFFECT SUBSCRIPTIONS ---
  useEffect(() => {
    setLoading(true);
    let unsubUser: (() => void) | null = null;
    let unsubUsers: (() => void) | null = null;
    let unsubEmergencies: (() => void) | null = null;
    let unsubNotifications: (() => void) | null = null;
    let unsubAuditLogs: (() => void) | null = null;
    let unsubSettings: (() => void) | null = null;

    // 1. Subscribe current auth user state
    unsubUser = dbService.getCurrentUser((user) => {
      setCurrentUser(user);
      setLoading(false);

      if (user) {
        // Unsubscribe any previous listeners
        if (unsubNotifications) { unsubNotifications(); unsubNotifications = null; }
        if (unsubUsers) { unsubUsers(); unsubUsers = null; }
        if (unsubEmergencies) { unsubEmergencies(); unsubEmergencies = null; }
        if (unsubAuditLogs) { unsubAuditLogs(); unsubAuditLogs = null; }
        if (unsubSettings) { unsubSettings(); unsubSettings = null; }

        // Automatically fetch related lists
        unsubNotifications = dbService.onNotifications(user.uid, (notifs) => {
          setNotifications(notifs);
        });

        unsubUsers = dbService.onUsers((users) => {
          setAllUsers(users);
        });

        unsubEmergencies = dbService.onEmergencies((emList) => {
          setEmergencies(emList);
          
          // If there's an active emergency, update state with latest
          if (activeEmergency) {
            const latest = emList.find(e => e.id === activeEmergency.id);
            if (latest) {
              setActiveEmergency(latest);
            } else {
              setActiveEmergency(null);
            }
          }
        });

        // Only subscribe to audit logs if user is admin
        if (user.role === 'admin') {
          unsubAuditLogs = dbService.onAuditLogs((logs) => {
            setAuditLogs(logs);
          });
        } else {
          setAuditLogs([]);
        }

        unsubSettings = dbService.onSettings((settings) => {
          setSystemSettings(settings);
        });
      } else {
        setNotifications([]);
        setAllUsers([]);
        setEmergencies([]);
        setAuditLogs([]);
        setActiveEmergency(null);

        if (unsubNotifications) { unsubNotifications(); unsubNotifications = null; }
        if (unsubUsers) { unsubUsers(); unsubUsers = null; }
        if (unsubEmergencies) { unsubEmergencies(); unsubEmergencies = null; }
        if (unsubAuditLogs) { unsubAuditLogs(); unsubAuditLogs = null; }
        if (unsubSettings) { unsubSettings(); unsubSettings = null; }
      }
    });

    return () => {
      if (unsubUser) unsubUser();
      if (unsubUsers) unsubUsers();
      if (unsubEmergencies) unsubEmergencies();
      if (unsubNotifications) unsubNotifications();
      if (unsubAuditLogs) unsubAuditLogs();
      if (unsubSettings) unsubSettings();
    };
  }, [activeEmergency?.id]);

  // --- EMERGENCEY CHAT SUBSCRIPTION EFFECT ---
  useEffect(() => {
    if (!activeEmergency) {
      setMessages([]);
      return;
    }

    const unsubMessages = dbService.onMessages(activeEmergency.id, (msgs) => {
      setMessages(msgs);
      setTimeout(() => {
        endOfChatRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    });

    return () => {
      unsubMessages();
    };
  }, [activeEmergency?.id]);

  // --- AUTOMATIC CHAT RESPONSES TIMING EMULATOR ---
  useEffect(() => {
    if (activeEmergency && activeEmergency.status === 'completed' && !feedbackSubmitted) {
      setFeedbackSubmitted(false);
    }
  }, [activeEmergency?.status]);

  // --- HANDLERS ---
  const handleSOSTrigger = async () => {
    if (!currentUser) return;

    // Trigger phone vibration feedback immediately on click
    if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
      window.navigator.vibrate([600, 200, 600]);
    }

    const lat = geoCoordinates?.lat || 21.1702;
    const lng = geoCoordinates?.lng || 72.8311;

    const emId = await dbService.createEmergency({
      patientId: currentUser.uid,
      patientName: currentUser.name,
      patientPhone: currentUser.phone,
      category: sosCategory,
      description: sosDescription || `${sosCategory} emergency raised via SOS`,
      patientLat: lat,
      patientLng: lng,
      patientAddress: `Ghod Dod Road, Surat, Gujarat, India`,
      incidentPhotoUrl: sosPhotoPreview || undefined
    });

    // Instantly set active emergency locally to avoid any delay or hanging promise
    const em: Emergency = {
      id: emId,
      patientId: currentUser.uid,
      patientName: currentUser.name,
      patientPhone: currentUser.phone,
      category: sosCategory,
      description: sosDescription || `${sosCategory} emergency raised via SOS`,
      patientLat: lat,
      patientLng: lng,
      patientAddress: `Ghod Dod Road, Surat, Gujarat, India`,
      incidentPhotoUrl: sosPhotoPreview || undefined,
      status: 'requested',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    setActiveEmergency(em);

    setSosDescription('');
    setSosPhoto(null);
    setSosPhotoPreview(null);
  };

  const handleCancelEmergency = async () => {
    if (!activeEmergency) return;
    await dbService.updateEmergency(activeEmergency.id, { status: 'cancelled' });
    setActiveEmergency(null);
  };

  const handleAcceptCase = async (em: Emergency) => {
    if (!currentUser) return;
    
    const lat = geoCoordinates?.lat || 19.0760;
    const lng = geoCoordinates?.lng || 72.8777;

    const updates: Partial<Emergency> = {
      status: 'driver_assigned',
      ambulanceId: currentUser.uid,
      ambulanceName: currentUser.name,
      ambulancePhone: currentUser.phone,
      ambulanceLat: lat,
      ambulanceLng: lng,
      eta: '6 mins',
      distance: '2.1 km'
    };

    // Auto-link to Metro Lifeline Hospital if present
    const hosp = allUsers.find(u => u.role === 'hospital' && u.status === 'approved');
    if (hosp) {
      updates.hospitalId = hosp.uid;
      updates.hospitalName = hosp.name;
    }

    // Auto-link doctor
    const doc = allUsers.find(u => u.role === 'doctor' && u.status === 'approved');
    if (doc) {
      updates.doctorId = doc.uid;
      updates.doctorName = doc.name;
    }

    await dbService.updateEmergency(em.id, updates);
    setActiveEmergency(em);

    // Audit Log
    await dbService.addAuditLog({
      userId: currentUser.uid,
      userName: currentUser.name,
      userRole: currentUser.role,
      action: 'CASE_ACCEPTED',
      details: `Accepted case ${em.id}. Driving to patient.`,
      type: 'security'
    });

    // Notify patient
    await dbService.addNotification({
      userId: em.patientId,
      title: '🚑 Ambulance En-Route!',
      body: `${currentUser.name} has accepted your SOS. Vehicle Plate: ${currentUser.vehiclePlate || 'MH-12-EQ-4523'}. ETA: 6 mins.`,
      type: 'status_update',
      emergencyId: em.id
    });
  };

  const handleMarkArrived = async () => {
    if (!activeEmergency) return;
    await dbService.updateEmergency(activeEmergency.id, {
      status: 'driver_arrived',
      eta: 'Arrived',
      distance: '0 km'
    });

    // Notification
    await dbService.addNotification({
      userId: activeEmergency.patientId,
      title: '⚡ Ambulance Arrived!',
      body: 'Your ambulance and responder team has arrived on site.',
      type: 'status_update',
      emergencyId: activeEmergency.id
    });
  };

  const handleStartTransit = async () => {
    if (!activeEmergency) return;
    await dbService.updateEmergency(activeEmergency.id, {
      status: 'hospital_transit',
      eta: '4 mins',
      distance: '1.2 km'
    });

    // Notification
    await dbService.addNotification({
      userId: activeEmergency.patientId,
      title: '🚨 Transit Initiated',
      body: `Moving to ${activeEmergency.hospitalName || 'nearest hospital'} under medical emergency prioritization.`,
      type: 'status_update',
      emergencyId: activeEmergency.id
    });
  };

  const handleCompleteCase = async () => {
    if (!activeEmergency) return;
    await dbService.updateEmergency(activeEmergency.id, {
      status: 'completed',
      eta: 'Resolved',
      distance: '0 km'
    });
    
    // Deallocate beds
    if (activeEmergency.hospitalId) {
      setHospitalBeds(prev => ({
        ...prev,
        available: Math.max(0, prev.available - 1)
      }));
    }

    // Set feedback box active
    setFeedbackSubmitted(false);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEmergency || !currentUser || !chatInput.trim()) return;

    await dbService.addMessage(activeEmergency.id, currentUser, chatInput.trim());
    setChatInput('');
  };

  const handleFeedbackSubmit = async () => {
    if (!activeEmergency) return;
    await dbService.updateEmergency(activeEmergency.id, {
      rating: feedbackRating,
      feedback: feedbackText
    });
    setFeedbackSubmitted(true);
    setFeedbackText('');
    
    // Log audit
    await dbService.addAuditLog({
      userId: activeEmergency.patientId,
      userName: activeEmergency.patientName,
      userRole: 'patient',
      action: 'FEEDBACK_SUBMITTED',
      details: `Rating: ${feedbackRating} stars. Feed: ${feedbackText || 'None'}`,
      type: 'security'
    });

    setActiveEmergency(null);
  };

  const handleAdminBroadcast = async () => {
    if (!broadcastMessage.trim()) return;
    
    await dbService.addNotification({
      userId: 'all',
      title: '📢 Global Network Bulletin',
      body: broadcastMessage.trim(),
      type: 'system'
    });

    await dbService.addAuditLog({
      userId: currentUser?.uid || 'sim-admin',
      userName: currentUser?.name || 'Admin',
      userRole: 'admin',
      action: 'BROADCAST_SENT',
      details: `Broadcast bulletin: "${broadcastMessage.trim()}"`,
      type: 'admin_action'
    });

    setBroadcastMessage('');
  };

  const handleUpdateCredentials = async () => {
    if (!adminSelectedUserId) return;
    const selectedUser = allUsers.find(u => u.uid === adminSelectedUserId) || (currentUser?.uid === adminSelectedUserId ? currentUser : null);
    if (!selectedUser) {
      setAdminSaveError("Selected user not found.");
      return;
    }

    try {
      await dbService.saveProfile(adminSelectedUserId, {
        username: adminUsernameEdit.trim(),
        password: adminPasswordEdit.trim()
      });

      await dbService.addAuditLog({
        userId: currentUser?.uid || 'sim-admin',
        userName: currentUser?.name || 'Admin',
        userRole: 'admin',
        action: 'CREDENTIALS_MODIFIED',
        details: `Modified username/password credentials for user: ${selectedUser.name} (${selectedUser.role})`,
        type: 'admin_action'
      });

      setAdminSaveMessage(`Credentials for ${selectedUser.name} updated successfully!`);
      setAdminSaveError('');
      setTimeout(() => {
        setAdminSaveMessage('');
      }, 4000);
    } catch (err: any) {
      setAdminSaveError(err.message || "Failed to update credentials.");
      setAdminSaveMessage('');
      setTimeout(() => {
        setAdminSaveError('');
      }, 4000);
    }
  };

  const handleApproveUser = async (uid: string) => {
    await dbService.approveUser(uid, currentUser?.name || 'Master Admin');
  };

  const handleSuspendUser = async (uid: string) => {
    await dbService.suspendUser(uid, currentUser?.name || 'Master Admin');
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSosPhoto(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setSosPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // --- REGISTRATION & AUTH HANDLERS ---
  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');
    if (!regEmail || !regPass || !regName || !regPhone) {
      setRegError('All fields are mandatory.');
      return;
    }

    try {
      const extra: any = {};
      if (regRole === 'ambulance') {
        extra.vehiclePlate = regRoleField || 'MH-12-EQ-9988';
        extra.licenseNumber = 'AMB-LIC-44521';
        extra.isAvailable = true;
      } else if (regRole === 'doctor') {
        extra.medicalSpecialty = regRoleField || 'Emergency Care';
        extra.licenseNumber = 'MCI-99824';
        extra.isAvailable = true;
      } else if (regRole === 'police') {
        extra.policeBadge = regRoleField || 'BADGE-4421';
      } else if (regRole === 'volunteer') {
        extra.volunteerSkills = regRoleField || 'CPR, First Aid';
        extra.isAvailable = true;
      } else if (regRole === 'hospital') {
        extra.hospitalName = regName;
        extra.bedCapacity = { total: 100, available: 15, icuAvailable: 3 };
      }

      await dbService.register(regEmail, regPass, {
        email: regEmail,
        name: regName,
        phone: regPhone,
        role: regRole,
        status: regRole === 'patient' ? 'approved' : 'pending',
        latitude: geoCoordinates?.lat || 19.0760,
        longitude: geoCoordinates?.lng || 72.8777,
        ...extra
      });

      setShowRegister(false);
      setRegEmail('');
      setRegPass('');
      setRegName('');
      setRegPhone('');
      setRegRoleField('');
      window.location.reload();
    } catch (err: any) {
      setRegError(err.message || 'Failed to register profile.');
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!loginEmail || !loginPass) {
      setLoginError('Credentials cannot be empty.');
      return;
    }

    try {
      await dbService.login(loginEmail, loginPass);
      setLoginEmail('');
      setLoginPass('');
      window.location.reload();
    } catch (err: any) {
      setLoginError(err.message || 'Log-in failed.');
    }
  };

  // --- SIMULATION SWITCHER FOR DEMO/TESTING CONVENIENCE ---
  const handlePersonaSwitch = (simUser: UserProfile) => {
    localStorage.setItem('ll_sim_current_uid', simUser.uid);
    localStorage.setItem('ll_firebase_custom_uid', simUser.uid);
    // Trigger dynamic reload
    window.location.reload();
  };

  // --- CALCULATE MAP MARKERS ---
  const getMapMarkers = () => {
    const list: any[] = [];
    
    // 1. Patient marker (if there's an active emergency)
    const activeEms = emergencies.filter(e => e.status !== 'completed' && e.status !== 'cancelled');
    activeEms.forEach(em => {
      list.push({
        id: em.id,
        lat: em.patientLat,
        lng: em.patientLng,
        title: `🚨 SOS: ${em.patientName} (${em.category})`,
        role: 'patient',
        pulse: em.status === 'requested'
      });

      // If ambulance is assigned and active
      if (em.ambulanceLat && em.ambulanceLng) {
        list.push({
          id: `amb-${em.id}`,
          lat: em.ambulanceLat,
          lng: em.ambulanceLng,
          title: `🚑 Ambulance (${em.ambulanceName})`,
          role: 'ambulance',
          pulse: true
        });
      }
    });

    // 2. Add approved responders
    allUsers.forEach(u => {
      if (u.status === 'approved' && u.latitude && u.longitude && u.uid !== currentUser?.uid) {
        // Prevent duplicate marker with ambulance in route
        const inRoute = activeEms.find(e => e.ambulanceId === u.uid);
        if (!inRoute) {
          list.push({
            id: u.uid,
            lat: u.latitude,
            lng: u.longitude,
            title: u.name,
            role: u.role
          });
        }
      }
    });

    // Add current user marker
    if (currentUser && currentUser.latitude && currentUser.longitude) {
      list.push({
        id: currentUser.uid,
        lat: currentUser.latitude,
        lng: currentUser.longitude,
        title: `You: ${currentUser.name}`,
        role: currentUser.role,
        pulse: true
      });
    }

    return list;
  };

  // Create route points if ambulance is in transit
  const getRoutePoints = (): [number, number][] => {
    if (!activeEmergency || !activeEmergency.ambulanceLat) return [];
    
    if (activeEmergency.status === 'driver_assigned') {
      // Route between ambulance and patient
      return [
        [activeEmergency.ambulanceLat, activeEmergency.ambulanceLng],
        [activeEmergency.patientLat, activeEmergency.patientLng]
      ];
    } else if (activeEmergency.status === 'hospital_transit') {
      // Route between patient and hospital (seeded Hospital coordinate near Mumbai center)
      return [
        [activeEmergency.patientLat, activeEmergency.patientLng],
        [19.0600, 72.8900]
      ];
    }
    return [];
  };

  // Check if current user is blocked/waiting
  const isPending = currentUser && currentUser.status === 'pending';
  const isSuspended = currentUser && currentUser.status === 'suspended';

  // Statistics Calculation for Analytics
  const analyticsData = dbService.getAnalytics();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center">
        <div className="relative flex items-center justify-center">
          <div className="w-16 h-16 border-4 border-amber-500/20 border-t-amber-500 rounded-full animate-spin"></div>
          <Activity className="absolute text-amber-500 w-6 h-6 animate-pulse" />
        </div>
        <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300 font-mono mt-6 tracking-widest uppercase">
          Initializing LifeLink Nodes
        </h2>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-2 font-mono">Securing dynamic database connection...</p>
      </div>
    );
  }

  return (
    <div className={`min-h-screen transition-colors duration-300 flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 ${darkTheme ? 'dark' : ''}`}>
      
      {/* --- CRITICAL RED ALERT OVERLAY / SIREN BANNER --- */}
      {activeSirenEmergency && (
        <div className="bg-red-600 border-b-4 border-red-800 text-white p-4 text-center font-mono flex flex-col md:flex-row items-center justify-between gap-4 relative z-[9999] shadow-2xl animate-pulse">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center animate-ping shrink-0">
              <Radio className="w-6 h-6 text-white animate-pulse" />
            </div>
            <div className="text-left">
              <span className="font-extrabold text-sm tracking-widest uppercase text-white block">🚨 CRITICAL RED ALERT: ACTIVE SOS EMERGENCY IN AREA</span>
              <span className="text-xs text-red-100">
                Patient: <strong className="font-black text-amber-200 text-sm">{activeSirenEmergency.patientName}</strong> ({activeSirenEmergency.category}) • Location: Ghod Dod Road, Surat Grid • Status: {activeSirenEmergency.status.toUpperCase()}
              </span>
            </div>
          </div>
          <button
            onClick={() => handleMuteAlert(activeSirenEmergency.id)}
            className="px-5 py-2.5 bg-white text-red-600 font-black text-xs uppercase tracking-wider rounded-xl hover:bg-red-100 active:scale-95 transition-all shadow-md cursor-pointer shrink-0"
          >
            Acknowledge & Mute Siren
          </button>
        </div>
      )}

      {/* --- TOP BANNER CONTROL --- */}
      <div className="bg-slate-900 border-b border-red-500/20 text-slate-300 text-xs py-1.5 px-4 text-center font-mono flex items-center justify-center gap-2 relative z-50 shadow-sm">
        <Radio className="w-3.5 h-3.5 animate-pulse shrink-0 text-red-500" />
        <span className="font-extrabold tracking-widest uppercase text-slate-200">Emergency Operations Center Live Feed</span>
        <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-ping"></div>
      </div>

      {/* --- MAIN HEADER --- */}
      <header className="sticky top-0 z-40 bg-white/70 dark:bg-slate-950/70 backdrop-blur-md border-b border-slate-100 dark:border-slate-800 transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          
          {/* Logo & Title */}
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => setActiveTab('dash')}>
            <div className="w-10 h-10 bg-red-600 rounded-lg flex items-center justify-center shadow-lg shadow-red-900/20 shrink-0">
              <Activity className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-bold text-xl tracking-tight text-slate-900 dark:text-white flex items-center gap-1 leading-none">
                LifeLink
                <span className="text-red-500 underline decoration-2 underline-offset-4 font-black italic">PRO</span>
                <span className="text-[10px] py-0.5 px-2 ml-1.5 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 rounded-md border border-slate-200/50 dark:border-slate-700/50 font-mono font-bold">
                  v2.0
                </span>
              </span>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 hidden sm:block font-bold uppercase tracking-widest mt-1">
                {t.tagline}
              </p>
            </div>
          </div>

          {/* Right Header Operations */}
          <div className="flex items-center gap-3">
            
            {/* Global Language Switcher */}
            <div className="relative group">
              <button className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 shadow-sm cursor-pointer transition-all">
                <Languages className="w-3.5 h-3.5" />
                <span className="uppercase">{lang}</span>
              </button>
              <div className="absolute right-0 top-full mt-1.5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl shadow-xl p-1 w-28 hidden group-hover:block z-50">
                {(['en', 'hi', 'gu'] as Language[]).map((l) => (
                  <button
                    key={l}
                    onClick={() => setLang(l)}
                    className={`w-full text-left px-3 py-2 text-xs font-semibold rounded-lg capitalize transition-colors cursor-pointer ${lang === l ? 'bg-amber-500 text-white' : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'}`}
                  >
                    {l === 'en' ? 'English' : l === 'hi' ? 'हिंदी' : 'ગુજરાતી'}
                  </button>
                ))}
              </div>
            </div>

            {/* Mute Simulation Audio / Broadcast Mode */}
            <button
              onClick={() => setDarkTheme(!darkTheme)}
              className="p-2 bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shadow-sm transition-all"
            >
              <Sparkles className="w-4 h-4 text-amber-500 dark:text-amber-400" />
            </button>

            {/* Notification center trigger */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowNotifications(!showNotifications);
                  if (!showNotifications && currentUser) {
                    dbService.markNotificationsRead(currentUser.uid);
                  }
                }}
                className="p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shadow-sm relative transition-all"
              >
                <Bell className="w-4.5 h-4.5 text-slate-600 dark:text-slate-300" />
                {notifications.some(n => !n.read) && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full animate-ping"></span>
                )}
              </button>

              {/* Notification Center list */}
              {showNotifications && (
                <div className="absolute right-0 top-full mt-2 w-80 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-2xl p-4 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2 mb-3">
                    <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100">{t.notifications}</h3>
                    <span className="text-[10px] text-slate-400 font-mono">({notifications.length} logs)</span>
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-3 pr-1">
                    {notifications.length === 0 ? (
                      <div className="text-center py-6 text-xs text-slate-400">No new network alerts.</div>
                    ) : (
                      notifications.map(n => (
                        <div key={n.id} className="p-2.5 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800">
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{n.title}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-normal">{n.body}</p>
                          <span className="text-[9px] text-slate-400 mt-1.5 block font-mono">
                            {new Date(n.timestamp).toLocaleTimeString()}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Persona Simulator Selection Button (Very important for testing) */}
            <div className="relative">
              <button
                onClick={() => setIsPersonaSwitcherOpen(!isPersonaSwitcherOpen)}
                className="flex items-center gap-2 px-3 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-xl shadow-md text-xs font-bold cursor-pointer transition-all active:scale-95"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{currentUser ? `${t.switchRole}` : t.registerBtn}</span>
              </button>

              {isPersonaSwitcherOpen && (
                <div className="absolute right-0 top-full mt-2 w-72 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-2xl p-4 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                  <div className="border-b border-slate-100 dark:border-slate-800 pb-2 mb-3">
                    <h4 className="font-extrabold text-xs text-slate-400 uppercase tracking-wider font-mono">Select Active Role Profile</h4>
                    <p className="text-[10px] text-slate-400 mt-0.5">Switch active perspective to test routing & dashboard updates live.</p>
                  </div>
                  <div className="space-y-1 max-h-80 overflow-y-auto">
                    {allUsers.map((u) => (
                      <button
                        key={u.uid}
                        onClick={() => {
                          handlePersonaSwitch(u);
                          setIsPersonaSwitcherOpen(false);
                        }}
                        className={`w-full text-left p-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${currentUser?.uid === u.uid ? 'bg-amber-500 text-white' : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'}`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-base">
                            {u.role === 'patient' ? '🧑‍⚕️' : u.role === 'ambulance' ? '🚑' : u.role === 'doctor' ? '🩺' : u.role === 'hospital' ? '🏥' : u.role === 'police' ? '👮' : u.role === 'volunteer' ? '🤝' : '👑'}
                          </span>
                          <div>
                            <p className="truncate max-w-[150px]">{u.name}</p>
                            <p className={`text-[9px] capitalize ${currentUser?.uid === u.uid ? 'text-amber-100' : 'text-slate-400'}`}>
                              {u.role} • {u.status}
                            </p>
                          </div>
                        </div>
                        {currentUser?.uid === u.uid && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    ))}
                  </div>
                  <div className="border-t border-slate-100 dark:border-slate-800 mt-3 pt-2.5 flex gap-2">
                    <button 
                      onClick={() => {
                        setShowRegister(true);
                        setIsPersonaSwitcherOpen(false);
                      }}
                      className="flex-1 py-2 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400 border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                    >
                      + Create Custom Role
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Logout button */}
            {currentUser && (
              <button
                onClick={async () => {
                  await dbService.logout();
                  window.location.reload();
                }}
                className="p-2.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/20 dark:hover:bg-red-900/30 text-red-500 hover:text-red-600 border border-red-100/50 dark:border-red-900/20 rounded-xl cursor-pointer shadow-sm transition-all"
                title={t.logout}
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}

          </div>

        </div>
      </header>

      {/* --- PENDING OR SUSPENDED ACCOUNT BLOCKERS --- */}
      {currentUser && (isPending || isSuspended) && (
        <div className="max-w-3xl mx-auto px-4 py-12 text-center flex-1 flex flex-col items-center justify-center animate-in fade-in duration-300">
          <div className="p-4 bg-amber-500/10 border border-amber-500/20 text-amber-500 rounded-full animate-bounce mb-6">
            {isSuspended ? <XCircle className="w-12 h-12 text-red-500" /> : <ShieldAlert className="w-12 h-12" />}
          </div>
          <h2 className="text-2xl font-black text-slate-800 dark:text-white">
            {isSuspended ? t.suspendedAccount : t.pendingApproval}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-4 leading-relaxed max-w-lg">
            {isSuspended 
              ? 'Your access privileges have been temporarily suspended due to security compliance checks.' 
              : t.waitingAdminText}
          </p>

          {!isSuspended && (
            <div className="mt-8 p-5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-lg max-w-sm text-left">
              <h4 className="text-xs font-extrabold uppercase tracking-widest text-slate-400 font-mono mb-2">Simulation Sandbox Tip</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                Since you are in local sandbox mode, you can click the <strong className="text-amber-500 font-bold">Switch Persona Simulator</strong> button at the top right, select <strong className="text-slate-700 dark:text-slate-300">Master Admin (Admin)</strong>, verify/approve this profile, then switch back to instantly activate!
              </p>
            </div>
          )}
        </div>
      )}

      {/* --- UNAUTHENTICATED ENTRANCE SCREEN --- */}
      {!currentUser && (
        <div className="flex-1 max-w-7xl mx-auto px-4 py-12 flex flex-col lg:flex-row items-center justify-center gap-12">
          
          {/* Pitch Panel */}
          <div className="flex-1 max-w-lg space-y-6">
            <span className="px-3.5 py-1.5 bg-amber-500/10 border border-amber-500/20 text-amber-600 rounded-full text-xs font-mono font-bold tracking-widest uppercase inline-block">
              🚑 SECURE INTEGRATED TELEMETRY
            </span>
            <h2 className="text-4xl lg:text-5xl font-black leading-tight text-slate-900 dark:text-white tracking-tight">
              LifeLink Emergency Network
            </h2>
            <p className="text-base text-slate-500 dark:text-slate-400 leading-relaxed">
              A high-precision browser GIS network uniting citizens, emergency response fleets, doctors, clinics, and municipal traffic overrides in perfect real-time synchronization.
            </p>
            
            <div className="grid grid-cols-2 gap-4 pt-4">
              <div className="p-4 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-sm">
                <Activity className="w-6 h-6 text-red-500 mb-2" />
                <h4 className="text-sm font-bold">Real-time SOS</h4>
                <p className="text-xs text-slate-400 mt-1 leading-normal">Sub-second updates to nearby medical, police and volunteer vehicles.</p>
              </div>
              <div className="p-4 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-sm">
                <Navigation className="w-6 h-6 text-amber-500 mb-2" />
                <h4 className="text-sm font-bold">GIS Routing</h4>
                <p className="text-xs text-slate-400 mt-1 leading-normal">Animated street level tracking using Leaflet and OpenStreetMap.</p>
              </div>
            </div>
          </div>

          {/* Form Panel */}
          <div className="w-full max-w-md bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-3xl p-8 border border-slate-100 dark:border-slate-800 shadow-2xl transition-all">
            
            {showRegister ? (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">{t.registerBtn}</h3>
                <p className="text-xs text-slate-400">Join the LifeLink emergency network as patient, fleet driver or doctor.</p>
                
                {regError && <div className="p-3 bg-red-500/15 border border-red-500/20 text-red-500 text-xs rounded-xl font-mono">{regError}</div>}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono mb-1.5">Full Name</label>
                    <input type="text" value={regName} onChange={e => setRegName(e.target.value)} placeholder="Aarav Mehta" className="w-full text-xs p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/10 focus:border-amber-500" required />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono mb-1.5">Phone Contact</label>
                    <input type="tel" value={regPhone} onChange={e => setRegPhone(e.target.value)} placeholder="+91 99881 22412" className="w-full text-xs p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/10 focus:border-amber-500" required />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono mb-1.5">Email Address</label>
                  <input type="email" value={regEmail} onChange={e => setRegEmail(e.target.value)} placeholder="name@lifelink.org" className="w-full text-xs p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/10 focus:border-amber-500" required />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono mb-1.5">Secret Password</label>
                  <input type="password" value={regPass} onChange={e => setRegPass(e.target.value)} placeholder="••••••••" className="w-full text-xs p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/10 focus:border-amber-500" required />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono mb-1.5">Network Operation Role</label>
                  <select value={regRole} onChange={e => setRegRole(e.target.value as UserRole)} className="w-full text-xs p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/10 focus:border-amber-500 font-bold text-amber-500">
                    <option value="patient">Patient (Auto-Approved)</option>
                    <option value="ambulance">Ambulance Fleet Driver</option>
                    <option value="doctor">Medical Doctor Specialist</option>
                    <option value="hospital">Hospital Administrator</option>
                    <option value="police">Traffic Control Officer</option>
                    <option value="volunteer">Guardian First Responder</option>
                  </select>
                </div>

                {regRole !== 'patient' && (
                  <div className="animate-in slide-in-from-top-2 duration-150">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono mb-1.5">
                      {regRole === 'ambulance' ? t.licensePlate : regRole === 'doctor' ? 'Clinical Specialty' : regRole === 'police' ? t.badgeNumber : t.skills}
                    </label>
                    <input type="text" value={regRoleField} onChange={e => setRegRoleField(e.target.value)} placeholder={regRole === 'ambulance' ? 'MH-12-EQ-4523' : regRole === 'doctor' ? 'Cardiologist' : regRole === 'police' ? 'POL-9912' : 'CPR Certified, Trauma Response'} className="w-full text-xs p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/10 focus:border-amber-500" required />
                  </div>
                )}

                <button type="submit" className="w-full py-4 bg-gradient-to-r from-red-500 to-amber-500 hover:from-red-600 hover:to-amber-600 text-white font-bold text-sm rounded-xl shadow-lg active:scale-[0.98] transition-all cursor-pointer">
                  {t.registerBtn}
                </button>

                <p className="text-center text-xs text-slate-400 mt-4">
                  Already registered?{' '}
                  <button type="button" onClick={() => setShowRegister(false)} className="text-amber-500 font-bold hover:underline cursor-pointer">
                    Sign-In Instead
                  </button>
                </p>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">{t.loginBtn}</h3>
                <p className="text-xs text-slate-400">Secure credential handshake to access operations network.</p>

                {loginError && <div className="p-3 bg-red-500/15 border border-red-500/20 text-red-500 text-xs rounded-xl font-mono">{loginError}</div>}

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono mb-1.5">Username or Email</label>
                  <input type="text" value={loginEmail} onChange={e => setLoginEmail(e.target.value)} placeholder="e.g. masteradmin or email@lifelink.org" className="w-full text-xs p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/10 focus:border-amber-500 text-slate-800 dark:text-slate-100 font-mono" required />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono mb-1.5">Secret Password</label>
                  <input type="password" value={loginPass} onChange={e => setLoginPass(e.target.value)} placeholder="••••••••" className="w-full text-xs p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/10 focus:border-amber-500" required />
                </div>

                <button type="submit" className="w-full py-4 bg-gradient-to-r from-slate-900 to-slate-800 dark:from-amber-500 dark:to-orange-500 dark:hover:from-amber-600 dark:hover:to-orange-600 text-white font-bold text-sm rounded-xl shadow-lg active:scale-[0.98] transition-all cursor-pointer">
                  {t.loginBtn}
                </button>

                <p className="text-center text-xs text-slate-400 mt-4">
                  New responder?{' '}
                  <button type="button" onClick={() => setShowRegister(true)} className="text-amber-500 font-bold hover:underline cursor-pointer">
                    Create Secure Account
                  </button>
                </p>

                {/* Local Sandbox Quick Sign In shortcut (extremely friendly UX!) */}
                <div className="border-t border-slate-100 dark:border-slate-800 mt-6 pt-4 space-y-2">
                  <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 font-mono">Sandbox Demo Fast Access</h4>
                  <p className="text-[10px] text-slate-400 leading-relaxed">No password needed! Select an identity to automatically sign in:</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {SEED_USERS.map(u => (
                      <button
                        key={u.uid}
                        type="button"
                        onClick={() => handlePersonaSwitch(u)}
                        className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-lg hover:border-amber-500 text-[10px] font-bold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer capitalize"
                      >
                        {u.role}: {u.name.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

              </form>
            )}

          </div>

        </div>
      )}

      {/* --- MASTER OPERATIONS INTERFACE (AUTHORIZED USERS) --- */}
      {currentUser && !isPending && !isSuspended && (
        <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col md:flex-row gap-6">
          
          {/* NAVIGATION SIDEBAR */}
          <aside className="w-full md:w-64 shrink-0 flex flex-row md:flex-col gap-2 overflow-x-auto md:overflow-x-visible pb-3 md:pb-0">
            
            <button
              onClick={() => setActiveTab('dash')}
              className={`flex items-center gap-3 px-4 py-3.5 text-xs font-bold tracking-wide transition-all shrink-0 cursor-pointer ${activeTab === 'dash' ? 'bg-slate-100 dark:bg-slate-800/50 border-l-4 border-red-500 rounded-r-xl rounded-l-none text-slate-900 dark:text-white shadow-sm' : 'bg-white dark:bg-slate-900/30 hover:bg-slate-50 dark:hover:bg-slate-800/50 border border-slate-100/50 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl'}`}
            >
              <Activity className={`w-4 h-4 shrink-0 ${activeTab === 'dash' ? 'text-red-500' : ''}`} />
              <span>{translations[lang][currentUser.role as keyof typeof translations['en']] || 'Role'} Dashboard</span>
            </button>

            <button
              onClick={() => setActiveTab('map')}
              className={`flex items-center gap-3 px-4 py-3.5 text-xs font-bold tracking-wide transition-all shrink-0 cursor-pointer ${activeTab === 'map' ? 'bg-slate-100 dark:bg-slate-800/50 border-l-4 border-red-500 rounded-r-xl rounded-l-none text-slate-900 dark:text-white shadow-sm' : 'bg-white dark:bg-slate-900/30 hover:bg-slate-50 dark:hover:bg-slate-800/50 border border-slate-100/50 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl'}`}
            >
              <Navigation className={`w-4 h-4 shrink-0 ${activeTab === 'map' ? 'text-red-500' : ''}`} />
              <span>Network Master Map</span>
            </button>

            <button
              onClick={() => setActiveTab('analytics')}
              className={`flex items-center gap-3 px-4 py-3.5 text-xs font-bold tracking-wide transition-all shrink-0 cursor-pointer ${activeTab === 'analytics' ? 'bg-slate-100 dark:bg-slate-800/50 border-l-4 border-red-500 rounded-r-xl rounded-l-none text-slate-900 dark:text-white shadow-sm' : 'bg-white dark:bg-slate-900/30 hover:bg-slate-50 dark:hover:bg-slate-800/50 border border-slate-100/50 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl'}`}
            >
              <TrendingUp className={`w-4 h-4 shrink-0 ${activeTab === 'analytics' ? 'text-red-500' : ''}`} />
              <span>Real-Time Metrics</span>
            </button>

            {currentUser.role === 'admin' && (
              <button
                onClick={() => setActiveTab('audit')}
                className={`flex items-center gap-3 px-4 py-3.5 text-xs font-bold tracking-wide transition-all shrink-0 cursor-pointer ${activeTab === 'audit' ? 'bg-slate-100 dark:bg-slate-800/50 border-l-4 border-red-500 rounded-r-xl rounded-l-none text-slate-900 dark:text-white shadow-sm' : 'bg-white dark:bg-slate-900/30 hover:bg-slate-50 dark:hover:bg-slate-800/50 border border-slate-100/50 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl'}`}
              >
                <FileText className={`w-4 h-4 shrink-0 ${activeTab === 'audit' ? 'text-red-500' : ''}`} />
                <span>Security Audit Logs</span>
              </button>
            )}

            <button
              onClick={() => setActiveTab('settings')}
              className={`flex items-center gap-3 px-4 py-3.5 text-xs font-bold tracking-wide transition-all shrink-0 cursor-pointer ${activeTab === 'settings' ? 'bg-slate-100 dark:bg-slate-800/50 border-l-4 border-red-500 rounded-r-xl rounded-l-none text-slate-900 dark:text-white shadow-sm' : 'bg-white dark:bg-slate-900/30 hover:bg-slate-50 dark:hover:bg-slate-800/50 border border-slate-100/50 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-xl'}`}
            >
              <Settings className={`w-4 h-4 shrink-0 ${activeTab === 'settings' ? 'text-red-500' : ''}`} />
              <span>System & DB Settings</span>
            </button>

            {/* Quick mini state profile card on sidebar bottom */}
            <div className="hidden md:block mt-auto p-4 bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 rounded-2xl">
              <div className="flex items-center gap-2.5">
                <span className="text-xl">👤</span>
                <div>
                  <h4 className="text-xs font-black truncate max-w-[150px]">{currentUser.name}</h4>
                  <p className="text-[10px] text-slate-400 capitalize font-mono font-bold text-red-500">{currentUser.role} Account</p>
                </div>
              </div>
              <div className="mt-3 text-[10px] font-mono text-slate-400 space-y-1">
                <p>⚡ Lat: {geoCoordinates?.lat.toFixed(4) || 'Mumbai'}</p>
                <p>⚡ Lng: {geoCoordinates?.lng.toFixed(4) || 'Mumbai'}</p>
                <p>📱 {currentUser.phone}</p>
              </div>
            </div>

          </aside>

          {/* MAIN STAGE COMPONENT */}
          <main className="flex-1 min-w-0">
            
            {/* 1. ROLE-SPECIFIC ACTIVE DASHBOARD */}
            {activeTab === 'dash' && (
              <div className="space-y-6">

                {/* PATIENT ROLE DASHBOARD */}
                {currentUser.role === 'patient' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    
                    {/* SOS Trigger Card */}
                    <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-6 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2.5 text-red-500 mb-3">
                          <Radio className="w-5 h-5 animate-pulse" />
                          <h3 className="font-extrabold text-sm uppercase tracking-wider font-mono">Instant Emergency SOS</h3>
                        </div>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                          Pressing the button below instantly logs your precise GPS coordinates, auto-notifies the nearest approved ambulance, hospital clinical admins and traffic police.
                        </p>
                      </div>

                      {/* SOS Button Area */}
                      <div className="py-6 flex flex-col items-center justify-center">
                        {activeEmergency && (activeEmergency.status !== 'completed' && activeEmergency.status !== 'cancelled') ? (
                          <div className="text-center space-y-4">
                            <div className="relative flex items-center justify-center">
                              <div className="absolute w-24 h-24 bg-red-500/10 rounded-full animate-ping"></div>
                              <div className="w-20 h-20 bg-red-500 text-white rounded-full flex items-center justify-center shadow-lg shadow-red-500/20">
                                <Radio className="w-10 h-10 animate-pulse" />
                              </div>
                            </div>
                            <div>
                              <h4 className="text-lg font-black text-red-500 uppercase tracking-wider">Active SOS Sequence</h4>
                              <p className="text-xs text-slate-400 mt-1">Status: {activeEmergency.status.replace('_', ' ')}</p>
                            </div>
                            <button
                              onClick={handleCancelEmergency}
                              className="px-4 py-2 border border-red-200 hover:bg-red-50 text-red-500 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                            >
                              {t.cancellingSOS}
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={handleSOSTrigger}
                            className="relative w-44 h-44 rounded-full bg-gradient-to-tr from-red-600 to-red-500 hover:from-red-700 hover:to-red-600 text-white font-black text-xl tracking-widest shadow-2xl shadow-red-600/40 flex flex-col items-center justify-center gap-2 active:scale-95 transition-all group cursor-pointer border-4 border-slate-100 dark:border-slate-800 pulsing-ring"
                          >
                            <span className="absolute inset-0 rounded-full bg-red-500/20 group-hover:animate-ping"></span>
                            <Zap className="w-8 h-8 text-amber-300" />
                            <span>SOS</span>
                          </button>
                        )}
                      </div>

                      {/* Settings Config SOS form */}
                      <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono mb-1.5">Critical Category</label>
                            <select
                              value={sosCategory}
                              onChange={e => setSosCategory(e.target.value as EmergencyCategory)}
                              className="w-full text-xs p-3 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl font-bold text-red-500"
                            >
                              <option value="General">General Emergency</option>
                              <option value="Cardiac Arrest">Cardiac Arrest (Heart)</option>
                              <option value="Accident">Severe Accident/Trauma</option>
                              <option value="Stroke">Stroke symptoms</option>
                              <option value="Severe Trauma">Severe Trauma / Burns</option>
                              <option value="Respiratory Distress">Respiratory Distress</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono mb-1.5">Incident Capture (Optional)</label>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handlePhotoUpload}
                              className="hidden"
                              id="sos-photo-file"
                            />
                            <label
                              htmlFor="sos-photo-file"
                              className="w-full text-xs p-3 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-850 cursor-pointer flex items-center justify-center gap-1.5 text-slate-500 font-bold"
                            >
                              <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                              <span className="truncate">{sosPhoto ? sosPhoto.name : 'Photo upload'}</span>
                            </label>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono mb-1.5">Brief Notes / Critical Symptoms</label>
                          <input
                            type="text"
                            value={sosDescription}
                            onChange={e => setSosDescription(e.target.value)}
                            placeholder="Describe injury, current state of patient..."
                            className="w-full text-xs p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/10 focus:border-red-500"
                          />
                        </div>
                      </div>

                    </div>

                    {/* Right side tracking / rating card */}
                    <div className="lg:col-span-5 space-y-6">
                      
                      {activeEmergency && (activeEmergency.status !== 'completed' && activeEmergency.status !== 'cancelled') ? (
                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-5">
                          <h3 className="font-extrabold text-sm uppercase tracking-wider font-mono text-slate-400">Live Case Telemetry</h3>
                          
                          <div className="p-4 bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 rounded-2xl flex items-center gap-3">
                            <Clock className="w-5 h-5 animate-spin" />
                            <div>
                              <p className="text-[11px] uppercase tracking-wider font-mono font-bold">Ambulance Transit Position</p>
                              <p className="text-xs font-black mt-0.5">
                                ETA: {activeEmergency.eta || 'Assigning nearest fleet...'} • Distance: {activeEmergency.distance || 'Pending'}
                              </p>
                            </div>
                          </div>

                          <div className="space-y-3 font-mono text-xs">
                            <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-2">
                              <span className="text-slate-400">Case ID:</span>
                              <span className="font-bold text-slate-600 dark:text-slate-300">{activeEmergency.id}</span>
                            </div>
                            <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-2">
                              <span className="text-slate-400">Assigned Driver:</span>
                              <span className="font-bold text-slate-600 dark:text-slate-300">{activeEmergency.ambulanceName || 'Searching...'}</span>
                            </div>
                            <div className="flex justify-between border-b border-slate-50 dark:border-slate-800/40 pb-2">
                              <span className="text-slate-400">Destination Clinic:</span>
                              <span className="font-bold text-slate-600 dark:text-slate-300">{activeEmergency.hospitalName || 'Preparing intake...'}</span>
                            </div>
                            <div className="flex justify-between pb-1">
                              <span className="text-slate-400">Clinical Support:</span>
                              <span className="font-bold text-slate-600 dark:text-slate-300">{activeEmergency.doctorName || 'Standby'}</span>
                            </div>
                          </div>

                          {/* Mini Map */}
                          <LeafletMap 
                            centerLat={activeEmergency.patientLat} 
                            centerLng={activeEmergency.patientLng} 
                            zoom={15}
                            height="200px"
                            markers={getMapMarkers()}
                            routePoints={getRoutePoints()}
                          />
                        </div>
                      ) : activeEmergency && activeEmergency.status === 'completed' && !feedbackSubmitted ? (
                        // FEEDBACK SYSTEM POST CASE
                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4 text-center animate-in fade-in duration-300">
                          <div className="p-3 bg-emerald-500/15 border border-emerald-500/20 text-emerald-500 rounded-full w-14 h-14 flex items-center justify-center mx-auto mb-2">
                            <CheckCircle2 className="w-8 h-8" />
                          </div>
                          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">{t.ratingTitle}</h3>
                          <p className="text-xs text-slate-400 leading-relaxed">{t.ratingDesc}</p>
                          
                          <div className="flex justify-center gap-2 py-2">
                            {[1, 2, 3, 4, 5].map(star => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => setFeedbackRating(star)}
                                className="text-2xl transition-transform hover:scale-110 cursor-pointer"
                              >
                                <Star className={`w-7 h-7 ${feedbackRating >= star ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                              </button>
                            ))}
                          </div>

                          <textarea
                            value={feedbackText}
                            onChange={e => setFeedbackText(e.target.value)}
                            placeholder="Add any medical notes, responder praise, or complaint details..."
                            rows={3}
                            className="w-full text-xs p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                          />

                          <button
                            onClick={handleFeedbackSubmit}
                            className="w-full py-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold text-xs rounded-xl shadow cursor-pointer"
                          >
                            {t.submitFeedback}
                          </button>
                        </div>
                      ) : (
                        // Welcome box patient
                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm text-center">
                          <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-2xl mb-4 text-left">
                            <h4 className="text-xs font-extrabold uppercase tracking-widest text-slate-400 font-mono mb-2 flex items-center gap-1">
                              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                              Interactive Experience Tutorial
                            </h4>
                            <p className="text-xs text-slate-500 leading-relaxed">
                              To test the end-to-end medical routing:
                              <br />
                              1. Select a category (e.g. <strong className="text-red-500">Cardiac Arrest</strong>) and click <strong className="text-red-500">TRIGGER SOS</strong>.
                              <br />
                              2. The Simulation engine automatically assigns an ambulance and starts real-time driving.
                              <br />
                              3. Feel free to use the <strong>Persona Switcher</strong> dropdown at the top right to log in as the assigned driver, doctor, or traffic coordinator to take active decisions!
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Messaging Section */}
                      {activeEmergency && (activeEmergency.status !== 'completed' && activeEmergency.status !== 'cancelled') && (
                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-4 shadow-sm flex flex-col h-[300px]">
                          <div className="flex items-center gap-2 pb-3 border-b border-slate-50 dark:border-slate-850 mb-3">
                            <MessageSquare className="w-4 h-4 text-amber-500" />
                            <h4 className="font-extrabold text-xs uppercase tracking-wider font-mono text-slate-600 dark:text-slate-300">{t.chatTitle}</h4>
                          </div>

                          {/* Chat feed */}
                          <div className="flex-1 overflow-y-auto space-y-3 mb-3 pr-1 text-xs">
                            {messages.map(msg => (
                              <div key={msg.id} className={`flex flex-col ${msg.senderId === currentUser.uid ? 'items-end' : 'items-start'}`}>
                                <div className="flex items-center gap-1 text-[10px] text-slate-400 font-mono mb-0.5">
                                  <span>{msg.senderName}</span>
                                  <span className="capitalize">({msg.senderRole})</span>
                                </div>
                                <div className={`px-3 py-2 rounded-2xl max-w-[80%] leading-relaxed ${msg.senderId === currentUser.uid ? 'bg-amber-500 text-white rounded-tr-none' : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-none'}`}>
                                  {msg.message}
                                </div>
                              </div>
                            ))}
                            <div ref={endOfChatRef} />
                          </div>

                          {/* Input */}
                          <form onSubmit={handleSendChat} className="flex gap-2">
                            <input
                              type="text"
                              value={chatInput}
                              onChange={e => setChatInput(e.target.value)}
                              placeholder="Type secured dispatch note..."
                              className="flex-1 text-xs px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-amber-500 focus:border-amber-500"
                            />
                            <button
                              type="submit"
                              className="p-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl shadow cursor-pointer transition-colors"
                            >
                              <Send className="w-4 h-4" />
                            </button>
                          </form>
                        </div>
                      )}

                    </div>

                  </div>
                )}

                {/* AMBULANCE DRIVER DASHBOARD */}
                {currentUser.role === 'ambulance' && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div>
                        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Emergency Fleet Dashboard</h2>
                        <p className="text-xs text-slate-400">Available units matching dispatch criteria near Santacruz East.</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-400 font-mono">Duty Status:</span>
                        <span className="px-3 py-1 bg-emerald-500/10 text-emerald-500 rounded-full text-xs font-bold font-mono">ACTIVE (ON-CALL)</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                      
                      {/* Incoming Emergencies Request Queue */}
                      <div className="lg:col-span-6 space-y-4">
                        <h3 className="font-extrabold text-xs uppercase tracking-widest text-slate-400 font-mono flex items-center gap-1.5">
                          <Radio className="w-4.5 h-4.5 animate-pulse text-red-500" />
                          Dispatcher Incidents Queue
                        </h3>

                        {emergencies.filter(e => e.status !== 'completed' && e.status !== 'cancelled').length === 0 ? (
                          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-8 text-center text-slate-400 text-xs">
                            No dispatch cases are currently requested.
                          </div>
                        ) : (
                          emergencies.filter(e => e.status !== 'completed' && e.status !== 'cancelled').map(em => (
                            <div key={em.id} className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <span className="w-2 h-2 bg-red-500 rounded-full animate-ping"></span>
                                  <span className="px-2 py-0.5 bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-[10px] font-black font-mono uppercase tracking-wider rounded">
                                    {em.category}
                                  </span>
                                </div>
                                <span className="text-[10px] text-slate-400 font-mono">
                                  {new Date(em.createdAt).toLocaleTimeString()}
                                </span>
                              </div>

                              <div>
                                <h4 className="font-bold text-sm text-slate-800 dark:text-slate-100">Patient: {em.patientName}</h4>
                                <p className="text-xs text-slate-400 mt-1">Symptom notes: {em.description}</p>
                              </div>

                              <div className="flex items-center gap-1.5 text-xs text-slate-500 font-mono">
                                <MapPin className="w-4 h-4 text-amber-500 shrink-0" />
                                <span className="truncate">{em.patientAddress || 'Santacruz West, Mumbai'}</span>
                              </div>

                              {em.ambulanceId ? (
                                <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/30 rounded-xl">
                                  <p className="text-xs font-bold text-amber-800 dark:text-amber-400">
                                    Case assigned to: {em.ambulanceName}
                                  </p>
                                  <div className="flex gap-2 mt-3.5">
                                    {em.ambulanceId === currentUser.uid && em.status === 'driver_assigned' && (
                                      <button
                                        onClick={handleMarkArrived}
                                        className="flex-1 py-2 px-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-xs font-bold rounded-xl shadow cursor-pointer transition-colors"
                                      >
                                        {t.markArrived}
                                      </button>
                                    )}
                                    {em.ambulanceId === currentUser.uid && em.status === 'driver_arrived' && (
                                      <button
                                        onClick={handleStartTransit}
                                        className="flex-1 py-2 px-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-xs font-bold rounded-xl shadow cursor-pointer transition-colors"
                                      >
                                        {t.startTransit}
                                      </button>
                                    )}
                                    {em.ambulanceId === currentUser.uid && em.status === 'hospital_transit' && (
                                      <button
                                        onClick={handleCompleteCase}
                                        className="flex-1 py-2 px-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white text-xs font-bold rounded-xl shadow cursor-pointer transition-colors"
                                      >
                                        {t.markCompleted}
                                      </button>
                                    )}
                                    <button
                                      onClick={() => setActiveEmergency(em)}
                                      className="py-2 px-3 border border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-850 text-slate-500 text-xs font-bold rounded-xl cursor-pointer"
                                    >
                                      Chat & GIS Map
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex gap-2 pt-2">
                                  <button
                                    onClick={() => handleAcceptCase(em)}
                                    className="flex-1 py-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white text-xs font-black rounded-xl shadow cursor-pointer transition-all active:scale-95"
                                  >
                                    Accept Case & Route Dispatch
                                  </button>
                                </div>
                              )}

                            </div>
                          ))
                        )}

                      </div>

                      {/* Live map on Driver dashboard */}
                      <div className="lg:col-span-6 space-y-6">
                        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-4">
                          <h3 className="font-extrabold text-xs uppercase tracking-widest text-slate-400 font-mono">Driver Navigation Center</h3>
                          
                          {activeEmergency ? (
                            <div className="space-y-4">
                              <div className="p-3 bg-amber-500/10 border border-amber-500/20 text-amber-600 rounded-2xl flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                  <Clock className="w-4 h-4 animate-spin text-amber-500" />
                                  <span className="text-xs font-extrabold font-mono uppercase">Case Transit Active</span>
                                </div>
                                <span className="text-xs font-black font-mono">Status: {activeEmergency.status}</span>
                              </div>

                              <LeafletMap 
                                centerLat={activeEmergency.patientLat} 
                                centerLng={activeEmergency.patientLng} 
                                zoom={15}
                                height="300px"
                                markers={getMapMarkers()}
                                routePoints={getRoutePoints()}
                              />
                            </div>
                          ) : (
                            <div className="text-center py-12 text-slate-400 text-xs font-mono">
                              Select or Accept an emergency incident queue card to open navigation telemetry.
                            </div>
                          )}
                        </div>
                      </div>

                    </div>
                  </div>
                )}

                {/* DOCTOR DASHBOARD */}
                {currentUser.role === 'doctor' && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div>
                        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Medical Specialist Portal</h2>
                        <p className="text-xs text-slate-400">Clinical consult notes & dynamic intake alerts.</p>
                      </div>
                      <div className="p-1 px-3 bg-amber-500/10 text-amber-500 text-xs font-bold font-mono rounded-full">
                        Specialty: {currentUser.medicalSpecialty || 'Emergency Care'}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      
                      {/* Consult alert cards */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                        <h3 className="font-extrabold text-xs uppercase tracking-widest text-slate-400 font-mono">Active Emergency Handover Queue</h3>
                        
                        {emergencies.filter(e => e.status !== 'completed' && e.status !== 'cancelled').length === 0 ? (
                          <div className="text-center py-12 text-slate-400 text-xs">No patients require standby specialist consult.</div>
                        ) : (
                          emergencies.filter(e => e.status !== 'completed' && e.status !== 'cancelled').map(em => (
                            <div key={em.id} className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-2xl space-y-3">
                              <div className="flex justify-between items-center">
                                <span className="font-bold text-xs">Patient: {em.patientName}</span>
                                <span className="px-2 py-0.5 bg-red-50 text-red-500 text-[9px] rounded font-mono font-bold uppercase">{em.category}</span>
                              </div>
                              <p className="text-xs text-slate-400">Notes: {em.description}</p>
                              
                              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-[10px] text-slate-500 font-mono">
                                <span>Transit status: {em.status}</span>
                                <button
                                  onClick={() => setActiveEmergency(em)}
                                  className="text-amber-500 hover:underline font-bold"
                                >
                                  View Intake Telemetry & Chat
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Doctor details and chat */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                        <h3 className="font-extrabold text-xs uppercase tracking-widest text-slate-400 font-mono">Intake Clinical Checklist</h3>
                        
                        {activeEmergency ? (
                          <div className="space-y-4">
                            <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/30 rounded-xl space-y-2">
                              <p className="text-xs font-bold">Standard Intake Protocol:</p>
                              <ul className="text-xs text-slate-500 space-y-1 list-disc list-inside">
                                <li>Review incident photo for trauma/burn details.</li>
                                <li>Intubate oxygen lines standby at hospital reception.</li>
                                <li>Ensure ECG/Defibrillator calibration setup.</li>
                              </ul>
                            </div>
                            <button
                              onClick={() => setActiveTab('map')}
                              className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl shadow cursor-pointer text-center block"
                            >
                              Track Ambulance on GIS Map
                            </button>
                          </div>
                        ) : (
                          <div className="text-center py-12 text-slate-400 text-xs">
                            Standby active emergency case detail in consult queue card to open.
                          </div>
                        )}
                      </div>

                    </div>
                  </div>
                )}

                {/* HOSPITAL ADMIN DASHBOARD */}
                {currentUser.role === 'hospital' && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div>
                        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Hospital Intake Terminal</h2>
                        <p className="text-xs text-slate-400">Emergency room bed allocation and fleet ETA monitoring.</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      
                      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-sm space-y-3">
                        <Hospital className="w-8 h-8 text-emerald-500" />
                        <div>
                          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest font-mono">General ER Beds</h4>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-2xl font-black text-slate-800 dark:text-white">{hospitalBeds.available}</span>
                            <span className="text-xs text-slate-400">/ {hospitalBeds.total} Free</span>
                          </div>
                        </div>
                        <div className="flex gap-2 pt-2">
                          <button
                            onClick={() => setHospitalBeds(prev => ({ ...prev, available: Math.max(0, prev.available - 1) }))}
                            className="px-2.5 py-1 bg-slate-50 dark:bg-slate-800 text-[10px] font-bold rounded border border-slate-100 dark:border-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            Allocate
                          </button>
                          <button
                            onClick={() => setHospitalBeds(prev => ({ ...prev, available: Math.min(prev.total, prev.available + 1) }))}
                            className="px-2.5 py-1 bg-slate-50 dark:bg-slate-800 text-[10px] font-bold rounded border border-slate-100 dark:border-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            Release
                          </button>
                        </div>
                      </div>

                      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-sm space-y-3">
                        <Activity className="w-8 h-8 text-red-500" />
                        <div>
                          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest font-mono">ICU Trauma Beds</h4>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-2xl font-black text-red-500">{hospitalBeds.icuAvailable}</span>
                            <span className="text-xs text-slate-400">Standby Available</span>
                          </div>
                        </div>
                        <div className="flex gap-2 pt-2">
                          <button
                            onClick={() => setHospitalBeds(prev => ({ ...prev, icuAvailable: Math.max(0, prev.icuAvailable - 1) }))}
                            className="px-2.5 py-1 bg-slate-50 dark:bg-slate-800 text-[10px] font-bold rounded border border-slate-100 dark:border-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            Allocate
                          </button>
                          <button
                            onClick={() => setHospitalBeds(prev => ({ ...prev, icuAvailable: prev.icuAvailable + 1 }))}
                            className="px-2.5 py-1 bg-slate-50 dark:bg-slate-800 text-[10px] font-bold rounded border border-slate-100 dark:border-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            Release
                          </button>
                        </div>
                      </div>

                      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-sm space-y-3">
                        <Clock className="w-8 h-8 text-amber-500" />
                        <div>
                          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest font-mono">Incoming ETA</h4>
                          <p className="text-sm font-black mt-2 text-slate-800 dark:text-white">
                            {emergencies.some(e => e.status === 'hospital_transit') 
                              ? '🚨 Active priority transit in grid!' 
                              : 'No incoming transits'}
                          </p>
                        </div>
                      </div>

                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                      <h3 className="font-extrabold text-xs uppercase tracking-widest text-slate-400 font-mono">Intake Monitor Queue</h3>
                      
                      {emergencies.filter(e => e.status !== 'completed' && e.status !== 'cancelled').length === 0 ? (
                        <div className="text-center py-12 text-slate-400 text-xs">No active cases bound to hospital coordinates.</div>
                      ) : (
                        <div className="space-y-3">
                          {emergencies.filter(e => e.status !== 'completed' && e.status !== 'cancelled').map(em => (
                            <div key={em.id} className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-2xl flex items-center justify-between gap-4">
                              <div>
                                <span className="px-2 py-0.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[9px] font-bold rounded tracking-wider uppercase font-mono">{em.category}</span>
                                <h4 className="text-xs font-bold mt-1 text-slate-800 dark:text-slate-200">Patient: {em.patientName} • Driver: {em.ambulanceName || 'Assigning...'}</h4>
                                <p className="text-[10px] text-slate-400 mt-0.5">ETA to Trauma: {em.eta || 'Calculating...'} • Distance: {em.distance || 'Preparing'}</p>
                              </div>
                              <button
                                onClick={() => {
                                  setActiveEmergency(em);
                                  setActiveTab('map');
                                }}
                                className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 text-[10px] font-bold rounded-lg hover:bg-slate-300 transition-colors cursor-pointer"
                              >
                                View Live Map Routing
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                  </div>
                )}

                {/* TRAFFIC POLICE DASHBOARD */}
                {currentUser.role === 'police' && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div>
                        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Traffic Control overrides</h2>
                        <p className="text-xs text-slate-400">Municipal Signal Override Interface for Emergency Priority Routing.</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      
                      {/* Corridor override */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-50 dark:border-slate-850 pb-2">
                          <h3 className="font-extrabold text-xs uppercase tracking-widest text-slate-400 font-mono">Green Corridor Override</h3>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${corridorActive ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                            {corridorActive ? 'ACTIVE SIGNAL PRIORITY' : 'STANDBY'}
                          </span>
                        </div>

                        <p className="text-xs text-slate-500 leading-relaxed">
                          Activating the green corridor signal override dynamically calibrates linked smart traffic signals along Link Rd and S.V Road, locking green priority waves for the approaching priority emergency transit.
                        </p>

                        <div className="py-4">
                          <button
                            onClick={() => {
                              setCorridorActive(!corridorActive);
                              dbService.addAuditLog({
                                userId: currentUser.uid,
                                userName: currentUser.name,
                                userRole: 'police',
                                action: 'GREEN_CORRIDOR_TOGGLE',
                                details: `Traffic corridor lock status changed to: ${!corridorActive}`,
                                type: 'admin_action'
                              });
                            }}
                            className={`w-full py-4 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer shadow active:scale-95 ${corridorActive ? 'bg-gradient-to-tr from-red-600 to-amber-500 text-white' : 'bg-gradient-to-tr from-green-500 to-teal-500 text-white'}`}
                          >
                            {corridorActive ? 'Deactivate Overrides' : 'Authorize & Lock Green Priority Wave'}
                          </button>
                        </div>
                      </div>

                      {/* Map alerts */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                        <h3 className="font-extrabold text-xs uppercase tracking-widest text-slate-400 font-mono">Approaching Transits</h3>
                        
                        {emergencies.filter(e => e.status === 'hospital_transit' || e.status === 'driver_assigned').length === 0 ? (
                          <div className="text-center py-12 text-slate-400 text-xs">No active transits requiring municipal clearing.</div>
                        ) : (
                          emergencies.filter(e => e.status === 'hospital_transit' || e.status === 'driver_assigned').map(em => (
                            <div key={em.id} className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl space-y-1">
                              <div className="flex justify-between items-center text-xs">
                                <span className="font-bold">Priority Patient: {em.patientName}</span>
                                <span className="px-1.5 py-0.5 bg-red-500/10 text-red-500 text-[8px] font-bold rounded">{em.category}</span>
                              </div>
                              <p className="text-[10px] text-slate-400">Assigned Transit Vehicle: {em.ambulanceName || 'TBD'}</p>
                              <p className="text-[10px] text-emerald-500 font-bold font-mono">Transit Sector: Link Road Intersection Wave</p>
                            </div>
                          ))
                        )}
                      </div>

                    </div>
                  </div>
                )}

                {/* VOLUNTEER DASHBOARD */}
                {currentUser.role === 'volunteer' && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div>
                        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Guardian Volunteer Portal</h2>
                        <p className="text-xs text-slate-400">Immediate neighborhood first-aid and CPR support networks.</p>
                      </div>
                      <button
                        onClick={() => setVolunteerDuty(!volunteerDuty)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold font-mono transition-colors cursor-pointer ${volunteerDuty ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-red-100 text-red-700 hover:bg-red-200'}`}
                      >
                        Duty: {volunteerDuty ? 'ON-CALL' : 'OFF-DUTY'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      
                      {/* Active neighborhood emergency queue */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                        <h3 className="font-extrabold text-xs uppercase tracking-widest text-slate-400 font-mono">Immediate Neighborhood Alerts</h3>
                        
                        {!volunteerDuty ? (
                          <div className="text-center py-12 text-slate-400 text-xs">Set duty status to ON-CALL to view grid alerts.</div>
                        ) : emergencies.filter(e => e.status === 'requested').length === 0 ? (
                          <div className="text-center py-12 text-slate-400 text-xs">No pending SOS within 3km grid radius.</div>
                        ) : (
                          emergencies.filter(e => e.status === 'requested').map(em => (
                            <div key={em.id} className="p-4 bg-red-500/5 border border-red-500/10 rounded-2xl space-y-3">
                              <div className="flex justify-between items-center text-xs">
                                <span className="font-bold">Neighbor: {em.patientName}</span>
                                <span className="px-1.5 py-0.5 bg-red-500 text-white text-[8px] font-bold rounded">{em.category}</span>
                              </div>
                              <p className="text-[11px] text-slate-500 leading-normal">Emergency notes: {em.description}</p>
                              
                              <div className="flex justify-between items-center text-[10px] text-slate-400 font-mono">
                                <span>Dist: 1.2km away</span>
                                <button
                                  onClick={() => {
                                    dbService.updateEmergency(em.id, {
                                      volunteerId: currentUser.uid,
                                      volunteerName: currentUser.name
                                    });
                                    setActiveEmergency(em);
                                    setActiveTab('map');
                                  }}
                                  className="text-amber-500 font-bold hover:underline"
                                >
                                  Accept Call & Open Map
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Volunteer guidelines */}
                      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                        <h3 className="font-extrabold text-xs uppercase tracking-widest text-slate-400 font-mono">First-Aid Guidelines</h3>
                        <div className="space-y-3 text-xs text-slate-500 leading-relaxed">
                          <p className="font-bold text-slate-700 dark:text-slate-300">🚨 Primary Protocol for Volunteers:</p>
                          <ul className="space-y-1.5 list-disc list-inside font-medium">
                            <li>Maintain bystander control and clear parking space for arriving ambulance.</li>
                            <li>Confirm breathing airway, start chest compressions (100-120/min) if Cardiac Arrest.</li>
                            <li>Apply heavy direct pressure to stem severe trauma blood loss.</li>
                          </ul>
                        </div>
                      </div>

                    </div>
                  </div>
                )}

                {/* MASTER ADMIN DASHBOARD */}
                {currentUser.role === 'admin' && (
                  <div className="space-y-6">
                    
                    {/* Welcome nitin */}
                    <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-950 text-white rounded-3xl p-6 border border-slate-800 shadow-xl relative overflow-hidden flex items-center justify-between gap-6">
                      <div className="space-y-2 z-10 max-w-lg">
                        <span className="px-3 py-1 bg-amber-500 text-slate-950 rounded-full text-[10px] font-black font-mono tracking-widest uppercase">
                          System Master Console Active
                        </span>
                        <h2 className="text-xl font-extrabold tracking-tight">Welcome, Nitin Dubey (T&tv)</h2>
                        <p className="text-xs text-slate-300 leading-normal">
                          You have absolute operational control. Moderate accounts, broadcast urgency directives, and monitor sub-second Leaflet GIS hospital transits.
                        </p>
                      </div>
                      <Shield className="w-20 h-20 text-slate-800 shrink-0 hidden sm:block stroke-[1.5]" />
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                      
                      {/* Approvals verification Queue */}
                      <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                        <h3 className="font-extrabold text-xs uppercase tracking-widest text-slate-400 font-mono flex items-center gap-1.5">
                          <Users className="w-4.5 h-4.5 text-amber-500" />
                          Responder Verification Queue
                        </h3>

                        {allUsers.filter(u => u.status === 'pending').length === 0 ? (
                          <div className="text-center py-12 text-slate-400 text-xs font-mono">Verification queue is clean. All responders approved.</div>
                        ) : (
                          <div className="space-y-3">
                            {allUsers.filter(u => u.status === 'pending').map(user => (
                              <div key={user.uid} className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-2xl flex items-start justify-between gap-4">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-xs">{user.name}</span>
                                    <span className="px-1.5 py-0.5 bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400 text-[8px] font-bold rounded capitalize">{user.role}</span>
                                  </div>
                                  <p className="text-[10px] text-slate-400 font-mono">Email: {user.email} • Phone: {user.phone}</p>
                                  <p className="text-[10px] text-slate-400 font-mono">
                                    ID/License Field: <strong className="text-slate-600 dark:text-slate-300">{user.vehiclePlate || user.medicalSpecialty || user.policeBadge || user.volunteerSkills || 'Attached Document'}</strong>
                                  </p>
                                </div>
                                <div className="flex gap-2 shrink-0">
                                  <button
                                    onClick={() => handleApproveUser(user.uid)}
                                    className="px-3 py-1.5 bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold rounded-lg cursor-pointer"
                                  >
                                    Verify
                                  </button>
                                  <button
                                    onClick={() => handleSuspendUser(user.uid)}
                                    className="px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white text-[10px] font-bold rounded-lg cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Broadcaster */}
                      <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                        <h3 className="font-extrabold text-xs uppercase tracking-widest text-slate-400 font-mono flex items-center gap-1.5">
                          <Radio className="w-4.5 h-4.5 text-amber-500" />
                          Global Network Broadcast Control
                        </h3>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          This pushes a high-priority alert dialogue block to all responders, hospital clinics and active patients across the entire region instantly.
                        </p>
                        
                        <div className="space-y-3">
                          <textarea
                            value={broadcastMessage}
                            onChange={e => setBroadcastMessage(e.target.value)}
                            placeholder="Enter system broad bulletins, e.g. 'Severe monsoon alert, all vehicles activate standby priorities on Link Road...'"
                            rows={3}
                            className="w-full text-xs p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                          />
                          <button
                            onClick={handleAdminBroadcast}
                            className="w-full py-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-bold text-xs rounded-xl shadow cursor-pointer uppercase tracking-wider"
                          >
                            {t.sendBroadcast}
                          </button>
                        </div>
                      </div>

                    </div>

                    {/* Operational Credentials & Account Administration Card */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-50 dark:border-slate-850 pb-3">
                        <div>
                          <h3 className="font-extrabold text-sm uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-1.5">
                            <Shield className="w-5 h-5 text-red-500 animate-pulse" />
                            System Accounts & Credentials Moderator
                          </h3>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Admin tool to manage system usernames and secure passwords for yourself and any other active responder/patient instantly.
                          </p>
                        </div>
                        <span className="px-2.5 py-1 bg-red-500/10 text-red-500 text-[10px] font-black uppercase rounded-full tracking-wider font-mono shrink-0 self-start sm:self-center">
                          Secured Control
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                        {/* Selector Column */}
                        <div className="md:col-span-5 space-y-2">
                          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono">
                            Select Account Profile
                          </label>
                          <select
                            value={adminSelectedUserId}
                            onChange={(e) => setAdminSelectedUserId(e.target.value)}
                            className="w-full text-xs p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl font-bold focus:outline-none focus:ring-2 focus:ring-red-500/10 focus:border-red-500"
                          >
                            {currentUser && (
                              <option value={currentUser.uid}>
                                {currentUser.name} (YOU - {currentUser.role})
                              </option>
                            )}
                            {allUsers
                              .filter(u => u.uid !== currentUser?.uid)
                              .map(u => (
                                <option key={u.uid} value={u.uid}>
                                  {u.name} ({u.role.toUpperCase()} - {u.email})
                                </option>
                              ))
                            }
                          </select>
                          <p className="text-[10px] text-slate-400 leading-relaxed">
                            Selecting an account automatically retrieves and pre-populates its custom credentials so you can view or modify them.
                          </p>
                        </div>

                        {/* Editors Column */}
                        <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono">
                              Username / Alias ID
                            </label>
                            <input
                              type="text"
                              value={adminUsernameEdit}
                              onChange={(e) => setAdminUsernameEdit(e.target.value)}
                              placeholder="e.g. masteradmin"
                              className="w-full text-xs p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-red-500/10 focus:border-red-500 font-mono text-slate-800 dark:text-slate-100"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono">
                              System Password
                            </label>
                            <input
                              type="text"
                              value={adminPasswordEdit}
                              onChange={(e) => setAdminPasswordEdit(e.target.value)}
                              placeholder="e.g. 123"
                              className="w-full text-xs p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl font-medium focus:outline-none focus:ring-2 focus:ring-red-500/10 focus:border-red-500 font-mono text-slate-800 dark:text-slate-100"
                            />
                          </div>

                          <div className="sm:col-span-2 pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="text-xs">
                              {adminSaveMessage && (
                                <p className="text-green-500 font-bold font-mono text-[11px] animate-pulse">✓ {adminSaveMessage}</p>
                              )}
                              {adminSaveError && (
                                <p className="text-red-500 font-bold font-mono text-[11px]">✗ {adminSaveError}</p>
                              )}
                            </div>
                            <button
                              onClick={handleUpdateCredentials}
                              className="px-6 py-3 bg-red-500 hover:bg-red-600 text-white font-bold text-xs rounded-xl shadow transition-colors cursor-pointer uppercase tracking-wider self-end shrink-0"
                            >
                              Update Credentials
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Active Incident Grid Table */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                      <h3 className="font-extrabold text-xs uppercase tracking-widest text-slate-400 font-mono">Regional Active Incidents Track</h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] text-slate-400 uppercase tracking-widest font-mono">
                              <th className="py-2.5 pb-3">Incident ID</th>
                              <th className="py-2.5 pb-3">Patient</th>
                              <th className="py-2.5 pb-3">Category</th>
                              <th className="py-2.5 pb-3">Status</th>
                              <th className="py-2.5 pb-3">Ambulance</th>
                              <th className="py-2.5 pb-3">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-50 dark:divide-slate-850/30">
                            {emergencies.map(em => (
                              <tr key={em.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                                <td className="py-3 font-mono font-bold text-slate-500">{em.id}</td>
                                <td className="py-3 font-bold">{em.patientName}</td>
                                <td className="py-3">
                                  <span className="px-2 py-0.5 bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-[9px] font-bold rounded">
                                    {em.category}
                                  </span>
                                </td>
                                <td className="py-3 capitalize text-amber-500 font-mono font-bold">{em.status.replace('_', ' ')}</td>
                                <td className="py-3 font-mono text-slate-500">{em.ambulanceName || 'Searching...'}</td>
                                <td className="py-3">
                                  <button
                                    onClick={() => {
                                      setActiveEmergency(em);
                                      setActiveTab('map');
                                    }}
                                    className="text-amber-500 font-bold hover:underline"
                                  >
                                    GIS Track
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                  </div>
                )}

              </div>
            )}

            {/* 2. MASTER MAP TAP */}
            {activeTab === 'map' && (
              <div className="space-y-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-3 border-b border-slate-50 dark:border-slate-850">
                    <div>
                      <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Emergency Dispatch Routing</h2>
                      <p className="text-xs text-slate-400">Street-level telemetry showing active SOS points (red) & response fleet (orange) in Surat.</p>
                    </div>
                    {activeEmergency && (
                      <div className="px-3.5 py-1.5 bg-red-50 dark:bg-red-950/30 border border-red-100 dark:border-red-900/30 text-red-500 font-bold text-xs rounded-xl flex items-center gap-1.5 font-mono">
                        <Activity className="w-3.5 h-3.5 animate-pulse" />
                        <span>Tracking: {activeEmergency.patientName} ({activeEmergency.category})</span>
                      </div>
                    )}
                  </div>

                  <LeafletMap 
                    centerLat={activeEmergency ? activeEmergency.patientLat : 21.1702} 
                    centerLng={activeEmergency ? activeEmergency.patientLng : 72.8311} 
                    zoom={activeEmergency ? 15 : 13}
                    height="500px"
                    markers={getMapMarkers()}
                    routePoints={getRoutePoints()}
                  />
                </div>
              </div>
            )}

            {/* 3. REAL-TIME ANALYTICS DASHBOARD */}
            {activeTab === 'analytics' && (
              <div className="space-y-6">
                
                {/* Visual Widgets Grid */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-1">
                    <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono">Daily Total SOS</h4>
                    <p className="text-3xl font-black text-slate-800 dark:text-white">{emergencies.length + 135}</p>
                    <span className="text-[10px] text-emerald-500 font-mono font-bold">▲ +12% vs last week</span>
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-1">
                    <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono">Average Fleet Response</h4>
                    <p className="text-3xl font-black text-amber-500 font-mono">8.4 mins</p>
                    <span className="text-[10px] text-emerald-500 font-mono font-bold">▼ -1.2m optimization</span>
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-1">
                    <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono">Active Response Vehicles</h4>
                    <p className="text-3xl font-black text-slate-800 dark:text-white">{allUsers.filter(u => u.role === 'ambulance' && u.status === 'approved').length}</p>
                    <span className="text-[10px] text-slate-400 font-mono">Units registered</span>
                  </div>
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-1">
                    <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono">Handover Resolution</h4>
                    <p className="text-3xl font-black text-emerald-500 font-mono">98.2%</p>
                    <span className="text-[10px] text-emerald-500 font-mono font-bold">▲ Peak network health</span>
                  </div>
                </div>

                {/* Charts Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  
                  {/* Monthly Trend Area Chart */}
                  <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                    <h3 className="font-extrabold text-xs uppercase tracking-widest text-slate-400 font-mono">Daily Incident Dispatch Density</h3>
                    <div className="h-[280px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={analyticsData.dailyRequests}>
                          <defs>
                            <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#EF4444" stopOpacity={0.2}/>
                              <stop offset="95%" stopColor="#EF4444" stopOpacity={0}/>
                            </linearGradient>
                            <linearGradient id="colorResolved" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#10B981" stopOpacity={0.2}/>
                              <stop offset="95%" stopColor="#10B981" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                          <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} tickLine={false} />
                          <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} />
                          <Tooltip />
                          <Area type="monotone" dataKey="count" stroke="#EF4444" strokeWidth={3} fillOpacity={1} fill="url(#colorCount)" name="Reported SOS" />
                          <Area type="monotone" dataKey="resolved" stroke="#10B981" strokeWidth={3} fillOpacity={1} fill="url(#colorResolved)" name="Safely Resolved" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Incident Category Pie */}
                  <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                    <h3 className="font-extrabold text-xs uppercase tracking-widest text-slate-400 font-mono font-bold">Emergency Category Breakdown</h3>
                    <div className="h-[200px] flex items-center justify-center">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={analyticsData.categories}
                            cx="50%"
                            cy="50%"
                            innerRadius={55}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {analyticsData.categories.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    {/* Pie Legend */}
                    <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-slate-500 max-h-20 overflow-y-auto">
                      {analyticsData.categories.map((item, index) => (
                        <div key={index} className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="truncate">{item.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                </div>

              </div>
            )}

            {/* 4. IMMUTABLE AUDIT LOGS FOR ADMIN */}
            {activeTab === 'audit' && currentUser.role === 'admin' && (
              <div className="space-y-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
                  <div>
                    <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Security & Dispatch Audit Trail</h2>
                    <p className="text-xs text-slate-400">Immutable security registration & SOS action logs tracked chronologically.</p>
                  </div>

                  <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2 font-mono text-xs">
                    {auditLogs.map((log) => (
                      <div key={log.id} className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-850 rounded-xl space-y-1.5 leading-relaxed">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="px-2 py-0.5 bg-slate-200 dark:bg-slate-800 text-slate-500 font-bold uppercase rounded">
                            {log.type}
                          </span>
                          <span className="text-slate-400">{new Date(log.timestamp).toLocaleString()}</span>
                        </div>
                        <p className="text-slate-800 dark:text-slate-200">
                          [<strong className="text-amber-500 font-bold">{log.action}</strong>] - {log.details}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          Auth uid: {log.userId} • Operator: {log.userName} ({log.userRole})
                        </p>
                      </div>
                    ))}
                  </div>

                </div>
              </div>
            )}

            {/* 5. SETTINGS PAGE */}
            {activeTab === 'settings' && (
              <div className="space-y-6">
                
                {/* Dynamic Configuration Settings */}
                <FirebaseConfigModal lang={lang} onConfigChanged={() => {}} />

                {/* Simulation Mode settings */}
                <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
                  <h3 className="font-extrabold text-sm uppercase tracking-wider font-mono text-slate-400">Simulation parameters</h3>
                  
                  <div className="space-y-4 text-xs font-mono">
                    <div className="flex items-center justify-between border-b border-slate-50 dark:border-slate-850 pb-3">
                      <div>
                        <p className="font-bold">Mute Simulated Responder Responses</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">If checked, ambulances won't auto-route when SOS is pressed (good for testing manual persona transitions).</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={systemSettings.simulatedMuted}
                        onChange={(e) => dbService.updateSettings({ simulatedMuted: e.target.checked })}
                        className="w-4 h-4 cursor-pointer"
                      />
                    </div>

                    <div className="flex items-center justify-between pb-1">
                      <div>
                        <p className="font-bold">Database Instance State</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">Clears all simulation overrides and restores original responder seeds.</p>
                      </div>
                      <button
                        onClick={() => {
                          localStorage.clear();
                          window.location.reload();
                        }}
                        className="px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Reset Local Database
                      </button>
                    </div>

                  </div>
                </div>

              </div>
            )}

          </main>

        </div>
      )}

      {/* --- FOOTER CRADLE --- */}
      <footer className="bg-white dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 mt-auto">
        <div className="max-w-7xl mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400 dark:text-slate-500 font-mono">
          <p>© 2026 LifeLink Emergency Response Inc. Secure clinical routing network.</p>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping"></span>
              <span>All nodes synced</span>
            </span>
          </div>
        </div>
      </footer>

    </div>
  );
}
