import { lazy, Suspense, useState } from 'react'
import { Crosshair, Play, Settings, Target, Users, Zap } from 'lucide-react'
import './App.css'
import './responsive.css'
import LobbyDancePreview from './LobbyDancePreview'

const TrainingArena = lazy(() => import('./game/TrainingArena'))

function App() {
  const [playing, setPlaying] = useState(false)
  const [selectedMode, setSelectedMode] = useState('training')

  if (playing) {
    return <Suspense fallback={<main className="game-loading"><span className="eyebrow">PREPARING ISLAND OPERATIONS</span><strong>Loading combat systems…</strong></main>}>
      <TrainingArena onExit={() => setPlaying(false)} />
    </Suspense>
  }

  return <main className="lobby">
    <div className="ambient ambient-one"/><div className="ambient ambient-two"/>
    <nav className="topbar">
      <a className="brand" href="#home">
        <span className="brand-mark"><Crosshair size={22}/></span>
        <span>ONTORS<span className="brand-light"> BATTLE ROYALE</span><small>EARLY ACCESS • BUILD 0.1.0</small></span>
      </a>
      <div className="nav-links"><a className="active" href="#home">হোম</a><a href="#modes">গেম মোড</a><a href="#about">সম্পর্কে</a></div>
      <div className="nav-actions"><span className="status-pill"><i/> SYSTEM ONLINE</span><button className="icon-btn" aria-label="Settings"><Settings size={18}/></button></div>
    </nav>
    <section className="hero-layout" id="home">
      <div className="hero-copy">
        <div className="season-label"><span/> THE ISLAND IS WAITING</div>
        <h1>DROP IN.<br/><span>SURVIVE.</span><br/>DOMINATE.</h1>
        <p className="hero-description">নিজের দক্ষতা তৈরি করো। যুদ্ধক্ষেত্রের জন্য প্রস্তুত হও।<br/>তোমার Battle Royale যাত্রা শুরু হোক এখান থেকেই।</p>
        <div className="hero-buttons">
          <button className="primary-btn" onClick={() => setPlaying(true)}><Play size={18} fill="currentColor"/> এখনই খেলো <span>→</span></button>
          <button className="secondary-btn" onClick={() => document.getElementById('modes')?.scrollIntoView({ behavior: 'smooth' })}>গেম মোড দেখো</button>
        </div>
        <div className="hero-meta"><div><strong>01</strong><span>PLAYABLE MODE</span></div><div><strong>∞</strong><span>TRAIN & IMPROVE</span></div><div><strong>FREE</strong><span>NO DOWNLOAD</span></div></div>
      </div>
      <div className="hero-visual">
        <div className="visual-glow"/>
        <LobbyDancePreview />
        <div className="island-art">
          <div className="sun-disc"/><div className="mountain mountain-back"/><div className="mountain mountain-front"/>
          <div className="island-platform"><div className="platform-top"/><div className="platform-side"/></div>
          <div className="pine pine-a"/><div className="pine pine-b"/><div className="pine pine-c"/>
          <div className="drop-crate"><span>SUPPLY</span><b>▦</b></div><div className="visual-crosshair"><Crosshair size={34}/></div>
        </div>
        <div className="visual-caption"><span>MAP 01 / THE WILDS</span><b>TRAINING ISLAND</b></div><div className="vertical-index">01 — 04</div>
      </div>
    </section>
    <section className="mode-section" id="modes">
      <div className="section-heading"><div><span className="eyebrow">CHOOSE YOUR EXPERIENCE</span><h2>যুদ্ধের প্রস্তুতি নাও</h2></div><span className="section-count">GAME MODES / 01</span></div>
      <div className="mode-grid">
        <button className={'mode-card featured ' + (selectedMode === 'training' ? 'chosen' : '')} onClick={() => setSelectedMode('training')}>
          <div className="mode-number">01 / AVAILABLE NOW</div><div className="mode-symbol"><Target size={27}/></div>
          <div className="mode-info"><h3>Island Operations</h3><p>একটি বড় দ্বীপে শত্রুদের মোকাবিলা করে শেষ পর্যন্ত টিকে থাকো।</p><span className="mode-tag"><i/> PLAYABLE</span></div><span className="mode-arrow">↗</span>
        </button>
        <div className="mode-card locked"><div className="mode-number">02 / COMING SOON</div><div className="mode-symbol"><Users size={27}/></div><div className="mode-info"><h3>Squad Battle Royale</h3><p>শেষ পর্যন্ত টিকে থাকো, হও বিজয়ী।</p><span className="mode-tag muted">IN DEVELOPMENT</span></div><span className="lock-mark">⌑</span></div>
        <div className="mode-card locked"><div className="mode-number">03 / COMING SOON</div><div className="mode-symbol"><Zap size={27}/></div><div className="mode-info"><h3>Squad Clash</h3><p>বন্ধুদের সঙ্গে দল বেঁধে লড়াই।</p><span className="mode-tag muted">PLANNED</span></div><span className="lock-mark">⌑</span></div>
      </div>
    </section>
    <footer className="footer" id="about"><div className="footer-brand">ONTORS <span>BATTLE ROYALE</span></div><p>একটি স্বাধীন browser-based game project.</p><div>© 2026 ONTORS • BUILT FOR THE WEB</div></footer>
  </main>
}

export default App
