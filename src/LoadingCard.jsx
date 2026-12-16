import developerPhoto from './assets/developer.png'

export default function LoadingCard({
  variant = 'initialization',
  stage = 'PREPARING ISLAND OPERATIONS',
  progress = null,
  title = 'যুদ্ধক্ষেত্র প্রস্তুত হচ্ছে',
  description = '',
  error = '',
  onRetry,
  onExit,
}) {
  const isTransition = variant === 'transition'
  const isLobby = variant === 'lobby'
  const isError = variant === 'error'

  return (
    <section className={`ontors-loading-screen ${variant}`} role={isError ? 'alert' : 'status'} aria-live="polite">
      <div className="loading-atmosphere" aria-hidden="true" />
      <article className="ontors-loading-card">
        <div className="loading-photo-panel">
          <img src={developerPhoto} alt="Ontors Battle Royale developer" />
          <span className="loading-photo-tag">CREATED BY ONTORS</span>
        </div>
        <div className="loading-content">
          <span className="loading-eyebrow">{stage}</span>
          {isTransition ? (
            <>
              <span className="loading-kicker">ONTORS • OPERATION CONTROL</span>
              <h2>{title}</h2>
              {description && <p>{description}</p>}
            </>
          ) : (
            <>
              <h1>ONTORS <span>BATTLE ROYALE</span></h1>
              <h2>{isError ? 'গেম শুরু করা যায়নি' : title}</h2>
              {isError && <pre className="loading-error-details">{error}</pre>}
            </>
          )}
          {!isError && (
            <div className="loading-progress-wrap">
              <div className="loading-progress-track">
                <i style={progress === null ? undefined : { width: `${Math.max(0, Math.min(100, progress))}%` }} />
              </div>
              <div className="loading-progress-label">
                <span>{isTransition ? 'LOADING NEXT OPERATION' : isLobby ? 'LOADING COMBAT SYSTEMS' : 'PREPARING GAME RESOURCES'}</span>
                {progress !== null && <b>{Math.round(progress)}%</b>}
              </div>
            </div>
          )}
          {isError && onRetry && <button className="loading-retry-btn" onClick={onRetry}>↻ আবার চেষ্টা করুন</button>}
          {onExit && <button className="loading-exit-btn" onClick={onExit}>লবিতে ফিরে যান</button>}
        </div>
        <span className="loading-card-index" aria-hidden="true">{isLobby ? '01' : isTransition ? '03' : '02'} / ONTORS</span>
      </article>
    </section>
  )
}
