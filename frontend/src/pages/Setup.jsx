import { KeyRound, Database, Server, Github } from "lucide-react";
export default function Setup() {
  return <div className="setup-screen"><div className="setup-card">
    <span className="setup-logo"><Database size={22} /></span><span className="eyebrow">FIRST-RUN CONFIGURATION</span>
    <h1>Connect your store workspace.</h1><p>The application is ready for configuration. Add your Supabase project details to enable sign-in and live store data.</p>
    <div className="setup-steps">
      <div><Database size={18} /><section><strong>Supabase project URL</strong><code>VITE_SUPABASE_URL</code><small>Supabase → Project Settings → API</small></section></div>
      <div><KeyRound size={18} /><section><strong>Publishable key</strong><code>VITE_SUPABASE_PUBLISHABLE_KEY</code><small>Supabase → API Keys → Publishable key</small></section></div>
      <div><Server size={18} /><section><strong>FastAPI endpoint</strong><code>VITE_API_BASE_URL</code><small>Local: http://localhost:8000</small></section></div>
    </div>
    <div className="setup-note">Copy frontend/.env.example to frontend/.env.local, fill in the values, and restart Vite. Never add a Supabase secret or service-role key here.</div>
    <a className="setup-link" href="https://github.com/HarshDAMnC/Crockery_inventory_management" target="_blank" rel="noreferrer"><Github size={16} /> View project repository</a>
  </div></div>;
}