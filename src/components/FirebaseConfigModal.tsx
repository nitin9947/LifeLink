import { useState } from 'react';
import { dbService } from '../services/db';
import { translations, Language } from '../utils/lang';
import { Server, Settings, CheckCircle, Database, HelpCircle, RefreshCw } from 'lucide-react';

interface FirebaseConfigModalProps {
  lang: Language;
  onConfigChanged: () => void;
}

export default function FirebaseConfigModal({ lang, onConfigChanged }: FirebaseConfigModalProps) {
  const t = translations[lang];
  const [configInput, setConfigInput] = useState('');
  const [error, setError] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [testing, setTesting] = useState(false);

  const isReal = dbService.isRealFirebase();

  const handleSave = () => {
    setError('');
    setIsSuccess(false);
    setTesting(true);

    try {
      // Clean string input to extract JSON config
      let cleaned = configInput.trim();
      if (cleaned.startsWith('const firebaseConfig =')) {
        cleaned = cleaned.replace('const firebaseConfig =', '').trim();
      }
      if (cleaned.endsWith(';')) {
        cleaned = cleaned.slice(0, -1).trim();
      }

      // Try parsing
      const parsed = JSON.parse(cleaned);
      if (!parsed.apiKey || !parsed.projectId) {
        throw new Error("Invalid format. Config must contain at least 'apiKey' and 'projectId'.");
      }

      const connected = dbService.setFirebaseConfig(parsed);
      if (connected) {
        setIsSuccess(true);
        setTimeout(() => {
          onConfigChanged();
          window.location.reload(); // Reload to refresh initialized app
        }, 1500);
      } else {
        throw new Error("Could not initialize Firebase connection with these values.");
      }
    } catch (err: any) {
      setError(err.message || "Failed to parse JSON. Please check syntax (double quotes are required).");
      setIsSuccess(false);
    } finally {
      setTesting(false);
    }
  };

  const handleDisconnect = () => {
    dbService.clearFirebaseConfig();
    onConfigChanged();
  };

  return (
    <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md rounded-2xl p-6 border border-slate-100 dark:border-slate-800 shadow-xl transition-all duration-300" id="firebase-config">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2.5 bg-amber-50 dark:bg-amber-900/30 text-amber-500 rounded-xl">
          <Database className="w-6 h-6" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">{t.firebaseHeader}</h3>
          <p className="text-xs text-slate-400 dark:text-slate-500 font-mono">Status: {isReal ? 'Real Firebase Linked' : 'In-Memory Simulation Engine Active'}</p>
        </div>
      </div>

      <p className="text-sm text-slate-500 dark:text-slate-400 mb-5 leading-relaxed">
        {t.firebaseDesc}
      </p>

      {isReal ? (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-800/30 rounded-xl flex items-start gap-3">
          <CheckCircle className="w-5 h-5 text-emerald-500 mt-0.5 shrink-0" />
          <div className="flex-1">
            <h4 className="text-sm font-semibold text-emerald-800 dark:text-emerald-400">{t.activeConfig}</h4>
            <p className="text-xs text-emerald-600 dark:text-emerald-500/80 mt-1 font-mono">
              Live updates, messaging, and coordinates are syncing to Firestore.
            </p>
            <button
              onClick={handleDisconnect}
              className="mt-3 px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
            >
              {t.disconnectFirebase}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2 font-mono">
              firebaseConfig Object JSON
            </label>
            <textarea
              value={configInput}
              onChange={(e) => setConfigInput(e.target.value)}
              placeholder={`{
  "apiKey": "AIzaSy...",
  "authDomain": "...",
  "projectId": "...",
  "storageBucket": "...",
  "messagingSenderId": "...",
  "appId": "..."
}`}
              rows={6}
              className="w-full font-mono text-xs p-3.5 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 border border-slate-100 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 placeholder:text-slate-300 dark:placeholder:text-slate-700 transition-all shadow-inner"
            />
          </div>

          {error && (
            <div className="p-3.5 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 text-xs rounded-xl border border-red-100 dark:border-red-900/30 leading-relaxed font-mono">
              ⚠️ {error}
            </div>
          )}

          {isSuccess && (
            <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 text-xs rounded-xl border border-emerald-100 dark:border-emerald-900/30 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>Database handshake verified! Reloading node...</span>
            </div>
          )}

          <div className="flex gap-3">
            <button
              onClick={handleSave}
              disabled={testing || !configInput}
              className="flex-1 flex items-center justify-center gap-2 py-3 px-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 disabled:from-slate-100 disabled:to-slate-100 disabled:dark:from-slate-800 disabled:dark:to-slate-800 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl shadow-md hover:shadow-lg active:scale-[0.98] transition-all cursor-pointer"
            >
              {testing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{t.validating}</span>
                </>
              ) : (
                <>
                  <Server className="w-4 h-4" />
                  <span>{t.saveConfig}</span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 text-slate-400 dark:text-slate-500 text-xs font-mono">
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Pasting config enables full multidevice cloud synchronization automatically.</span>
          </div>
        </div>
      )}
    </div>
  );
}
