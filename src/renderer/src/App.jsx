import React, { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import DOMPurify from 'dompurify'
import 'katex/dist/katex.min.css'

const MAX_TABS = 6

// SVGサニタイズ＋スケーリング処理
function prepareSvg(raw) {
  const clean = DOMPurify.sanitize(raw, {
    USE_PROFILES: { svg: true, svgFilters: true },
  })
  const parser = new DOMParser()
  const doc = parser.parseFromString(clean, 'image/svg+xml')
  const svg = doc.querySelector('svg')
  if (!svg) return clean

  // viewBoxがなければwidth/heightから生成してアスペクト比を保持する
  if (!svg.getAttribute('viewBox')) {
    const w = parseFloat(svg.getAttribute('width'))
    const h = parseFloat(svg.getAttribute('height'))
    if (w > 0 && h > 0) svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
  }

  // コンテナ幅に収まるよう width="100%" に統一し、高さはviewBoxから自動計算
  svg.setAttribute('width', '100%')
  svg.removeAttribute('height')

  return new XMLSerializer().serializeToString(svg)
}

function SvgViewer({ data }) {
  return (
    <div
      style={{ maxWidth: '100%' }}
      dangerouslySetInnerHTML={{ __html: prepareSvg(data) }}
    />
  )
}

function genTitle(res) {
  if (res.type === 'image') return `${res.meta.width}×${res.meta.height}`
  if (res.type === 'svg')   return 'SVG'
  // markdown: 最初の非空行から # を除いた先頭10文字
  const line = res.data.split('\n').find(l => l.trim()) ?? ''
  const text = line.replace(/^#+\s*/, '').trim()
  return text.slice(0, 10) || 'Paste'
}

const S = {
  root: {
    height: '100vh',
    display: 'flex',
    flexDirection: 'column',
    borderRadius: '14px',
    overflow: 'hidden',
    backdropFilter: 'blur(40px) saturate(180%)',
    WebkitBackdropFilter: 'blur(40px) saturate(180%)',
    background: 'rgba(0, 0, 0, 0.55)',
    border: '1px solid rgba(255, 255, 255, 0.14)',
    boxShadow: '0 8px 40px rgba(0,0,0,0.45)',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    color: '#ffffff',
  },
  // タイトルバー全体をドラッグ領域にし、子要素で no-drag を上書き
  titlebar: {
    height: '38px',
    flexShrink: 0,
    WebkitAppRegion: 'drag',
    display: 'flex',
    alignItems: 'center',
    padding: '0 8px 0 10px',
    gap: '4px',
    borderBottom: '1px solid rgba(255,255,255,0.08)',
    background: 'rgba(255,255,255,0.04)',
    minWidth: 0,
  },
  tabsScroll: {
    WebkitAppRegion: 'no-drag',
    display: 'flex',
    alignItems: 'center',
    gap: '3px',
    overflowX: 'auto',
    flexGrow: 1,
    minWidth: 0,
    // スクロールバー非表示
    scrollbarWidth: 'none',
    msOverflowStyle: 'none',
  },
  tab: (active) => ({
    WebkitAppRegion: 'no-drag',
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    padding: '3px 6px 3px 9px',
    borderRadius: '6px',
    cursor: 'pointer',
    flexShrink: 0,
    maxWidth: '110px',
    fontSize: '11px',
    fontWeight: active ? 600 : 400,
    background: active ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.07)',
    border: active ? '1px solid rgba(255,255,255,0.22)' : '1px solid transparent',
    color: active ? '#fff' : 'rgba(255,255,255,0.55)',
    transition: 'background 0.12s, color 0.12s',
  }),
  tabTitle: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    flexGrow: 1,
    minWidth: 0,
  },
  tabClose: {
    WebkitAppRegion: 'no-drag',
    flexShrink: 0,
    width: '14px',
    height: '14px',
    borderRadius: '50%',
    border: 'none',
    background: 'transparent',
    color: 'rgba(255,255,255,0.45)',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '10px',
    padding: 0,
    lineHeight: 1,
  },
  pasteBtn: {
    WebkitAppRegion: 'no-drag',
    flexShrink: 0,
    padding: '4px 12px',
    fontSize: '12px',
    fontWeight: 600,
    borderRadius: '7px',
    border: '1px solid rgba(255,255,255,0.25)',
    cursor: 'pointer',
    background: 'rgba(255,255,255,0.15)',
    color: '#f0f0f0',
    marginLeft: '4px',
  },
  body: {
    flexGrow: 1,
    overflow: 'auto',
    padding: '14px 16px 16px',
    WebkitAppRegion: 'no-drag',
    display: 'flex',
    flexDirection: 'column',
  },
  preview: {
    flexGrow: 1,
    overflow: 'auto',
    borderRadius: '10px',
    padding: '12px 14px',
    background: 'rgba(255,255,255,0.07)',
    border: '1px solid rgba(255,255,255,0.12)',
  },
  hint: {
    fontSize: '12px',
    color: 'rgba(255,255,255,0.55)',
    margin: 'auto 0',
    lineHeight: 1.7,
    textAlign: 'center',
  },
  error: {
    fontSize: '12px',
    color: '#f87171',
    margin: 0,
  },
}

export default function App() {
  const [tabs, setTabs]         = useState([])
  const [activeId, setActiveId] = useState(null)
  const [error, setError]       = useState(null)
  const [copied, setCopied]     = useState(false)

  async function handleCopy() {
    if (!activeTab) return
    const payload = activeTab.type === 'image'
      ? { type: 'image', data: activeTab.data }
      : { type: 'text',  data: activeTab.data }
    await window.electronAPI.copyContent(payload)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  async function handlePaste() {
    setError(null)
    try {
      const res = await window.electronAPI.readClipboard()
      if (!res) { setError('クリップボードが空です'); return }
      const id = Date.now()
      setTabs(prev => {
        const next = [...prev, { id, title: genTitle(res), ...res }]
        // 上限を超えたら先頭を削除
        return next.length > MAX_TABS ? next.slice(next.length - MAX_TABS) : next
      })
      setActiveId(id)
    } catch (e) {
      setError(String(e))
    }
  }

  function closeTab(e, id) {
    e.stopPropagation()
    setTabs(prev => {
      const next = prev.filter(t => t.id !== id)
      if (activeId === id) {
        setActiveId(next.length > 0 ? next[next.length - 1].id : null)
      }
      return next
    })
  }

  const activeTab = tabs.find(t => t.id === activeId) ?? null

  return (
    <div style={S.root}>
      {/* タイトルバー: 空白部分がドラッグ領域 */}
      <div style={S.titlebar}>
        <div style={S.tabsScroll}>
          {tabs.map(tab => (
            <div
              key={tab.id}
              style={S.tab(tab.id === activeId)}
              onClick={() => setActiveId(tab.id)}
            >
              <span style={S.tabTitle}>{tab.title}</span>
              <button
                style={S.tabClose}
                onClick={(e) => closeTab(e, tab.id)}
                title="閉じる"
              >✕</button>
            </div>
          ))}
        </div>
        <button
          style={{ ...S.pasteBtn, opacity: activeTab ? 1 : 0.35 }}
          onClick={handleCopy}
          disabled={!activeTab}
        >
          {copied ? 'Copied!' : 'Copy'}
        </button>
        <button style={S.pasteBtn} onClick={handlePaste}>Paste</button>
      </div>

      {/* メインコンテンツ */}
      <div style={S.body}>
        {error && <p style={S.error}>{error}</p>}

        {activeTab && (
          <div style={S.preview}>
            {activeTab.type === 'image' && (
              <>
                <p style={{ margin: '0 0 6px', fontSize: '10px', color: 'rgba(255,255,255,0.5)' }}>
                  {activeTab.meta.width} × {activeTab.meta.height} px
                </p>
                <img src={activeTab.data} alt="pasted" style={{ maxWidth: '100%', borderRadius: '6px' }} />
              </>
            )}

            {activeTab.type === 'svg' && (
              <SvgViewer data={activeTab.data} />
            )}

            {activeTab.type === 'markdown' && (
              <div className="md">
                <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                  {activeTab.data}
                </ReactMarkdown>
              </div>
            )}
          </div>
        )}

        {!activeTab && !error && (
          <p style={S.hint}>
            「Paste」でクリップボードを取り込む<br />
            Cmd+Shift+P でウィンドウをトグル
          </p>
        )}
      </div>
    </div>
  )
}
