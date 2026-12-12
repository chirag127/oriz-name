import { useCallback, useMemo, useRef, useState } from 'react'
import {
  generateNames,
  KINDS,
  VIBES,
  type NameKind,
  type NameResult,
  type Vibe,
} from '../lib/generate'
import { estimateAvailability } from '../lib/availability'
import { Alert, AlertDescription } from '@chirag127/oriz-shell/ui/alert'
import { Badge } from '@chirag127/oriz-shell/ui/badge'
import { Button } from '@chirag127/oriz-shell/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@chirag127/oriz-shell/ui/card'
import { Input } from '@chirag127/oriz-shell/ui/input'
import { Label } from '@chirag127/oriz-shell/ui/label'
import { Progress } from '@chirag127/oriz-shell/ui/progress'

type AiState = 'idle' | 'thinking' | 'done' | 'error'

const VIBE_LABEL: Record<Vibe, string> = {
  techy: 'Techy',
  playful: 'Playful',
  luxe: 'Luxe',
  minimal: 'Minimal',
  retro: 'Retro',
  organic: 'Organic',
  edgy: 'Edgy',
  friendly: 'Friendly',
}
const KIND_LABEL: Record<NameKind, string> = {
  brand: 'Brand',
  product: 'Product',
  startup: 'Startup',
  username: 'Username',
  repo: 'Repo',
}

interface AiPick {
  name: string
  tagline: string
  why: string
}

export default function Generator() {
  const [keywords, setKeywords] = useState('')
  const [vibe, setVibe] = useState<Vibe>('retro')
  const [kind, setKind] = useState<NameKind>('startup')
  const [maxLen, setMaxLen] = useState(14)
  const [results, setResults] = useState<NameResult[]>([])
  const [selected, setSelected] = useState<NameResult | null>(null)
  const [spinning, setSpinning] = useState(false)
  const [seed, setSeed] = useState(0)

  const [ai, setAi] = useState<AiState>('idle')
  const [aiPicks, setAiPicks] = useState<AiPick[]>([])
  const [aiErr, setAiErr] = useState('')
  const abortRef = useRef<AbortController | null>(null)

  const kwList = useMemo(
    () =>
      keywords
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [keywords],
  )

  const spin = useCallback(() => {
    const nextSeed = (Date.now() ^ (Math.random() * 1e9)) >>> 0
    setSeed(nextSeed)
    setSpinning(true)
    setSelected(null)
    const out = generateNames({
      keywords: kwList,
      vibe,
      kind,
      count: 15,
      maxLen,
      seed: nextSeed,
    })
    // slot-machine reveal: stagger in
    setResults([])
    let i = 0
    const tick = () => {
      i++
      setResults(out.slice(0, i))
      if (i < out.length) {
        window.setTimeout(tick, 55)
      } else {
        setSpinning(false)
      }
    }
    window.setTimeout(tick, 120)
  }, [kwList, vibe, kind, maxLen])

  const runAi = useCallback(async () => {
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setAi('thinking')
    setAiErr('')
    setAiPicks([])
    try {
      // lazy-load the AI package only when the user asks for it
      const { complete } = await import('@chirag127/oz-ai')
      const brief = kwList.length ? kwList.join(', ') : '(none given)'
      const prompt = `Invent 5 original ${kind} names.
Vibe: ${vibe}. Keywords: ${brief}. Max ${maxLen} chars, easy to say, brandable.
Return ONLY minified JSON array, no prose:
[{"name":"","tagline":"(<=6 words)","why":"(<=14 words)"}]`
      const raw = await complete(prompt, {
        system:
          'You are a world-class brand naming expert. Output strict JSON only. No markdown fences.',
        signal: ctrl.signal,
        temperature: 0.9,
      })
      const json = raw.slice(raw.indexOf('['), raw.lastIndexOf(']') + 1)
      const parsed = JSON.parse(json) as AiPick[]
      const clean = parsed
        .filter((p) => p && p.name)
        .slice(0, 6)
        .map((p) => ({
          name: String(p.name).slice(0, 24),
          tagline: String(p.tagline ?? ''),
          why: String(p.why ?? ''),
        }))
      if (!clean.length) throw new Error('empty')
      setAiPicks(clean)
      setAi('done')
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return
      setAiErr('AI providers are all busy — the generator above still works.')
      setAi('error')
    }
  }, [kwList, vibe, kind, maxLen])

  const avail = selected ? estimateAvailability(selected.name) : null

  return (
    <section className="grid gap-6">
      <div className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="gen-keywords">
            Keywords <span className="font-normal text-muted-foreground">optional, comma or space</span>
          </Label>
          <Input
            id="gen-keywords"
            className="h-11"
            placeholder="e.g. spark, flow, orbit"
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && spin()}
          />
        </div>

        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="mb-2 text-sm font-semibold text-muted-foreground">Vibe</legend>
          {VIBES.map((v) => (
            <Button
              key={v}
              type="button"
              size="sm"
              variant={vibe === v ? 'default' : 'outline'}
              className="rounded-full"
              aria-pressed={vibe === v}
              onClick={() => setVibe(v)}
            >
              {VIBE_LABEL[v]}
            </Button>
          ))}
        </fieldset>

        <div className="flex flex-wrap items-end gap-4">
          <fieldset className="flex flex-wrap items-center gap-2">
            <legend className="mb-2 text-sm font-semibold text-muted-foreground">For a</legend>
            {KINDS.map((k) => (
              <Button
                key={k}
                type="button"
                size="sm"
                variant={kind === k ? 'default' : 'outline'}
                className="rounded-full"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
              >
                {KIND_LABEL[k]}
              </Button>
            ))}
          </fieldset>

          <div className="grid min-w-48 gap-2">
            <Label htmlFor="gen-len">
              Max length: <b>{maxLen}</b>
            </Label>
            <input
              id="gen-len"
              type="range"
              min={5}
              max={20}
              value={maxLen}
              onChange={(e) => setMaxLen(Number(e.target.value))}
              className="w-full accent-primary"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button size="lg" onClick={spin} disabled={spinning}>
            {spinning ? 'Lighting up…' : results.length ? 'Spin again' : 'Generate names'}
          </Button>
          <Button size="lg" variant="outline" onClick={runAi} disabled={ai === 'thinking'}>
            {ai === 'thinking' ? 'AI thinking…' : '✦ AI names + taglines'}
          </Button>
        </div>
      </div>

      {ai !== 'idle' && (
        <div className="grid gap-3" aria-live="polite">
          {ai === 'thinking' && <p className="text-lg text-muted-foreground">summoning the muse…</p>}
          {ai === 'error' && (
            <Alert variant="destructive">
              <AlertDescription>{aiErr}</AlertDescription>
            </Alert>
          )}
          {ai === 'done' && (
            <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr))]">
              {aiPicks.map((p, i) => {
                const a = estimateAvailability(p.name)
                return (
                  <Card key={i} size="sm">
                    <CardHeader>
                      <CardTitle className="text-xl font-semibold">{p.name}</CardTitle>
                      {p.tagline && <CardDescription className="italic">“{p.tagline}”</CardDescription>}
                    </CardHeader>
                    <CardContent>
                      {p.why && <p className="text-sm text-muted-foreground">{p.why}</p>}
                      <Badge variant="secondary" className={`self-start ${TONE[bucket(a.likelihood)]}`}>
                        {a.label}
                      </Badge>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

      {results.length > 0 && (
        <ul className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))]" aria-label="Generated names">
          {results.map((r, i) => (
            <li key={r.name} className="slot-in" style={{ animationDelay: `${i * 30}ms` }}>
              <Button
                type="button"
                variant="outline"
                aria-pressed={selected?.name === r.name}
                className={`h-auto w-full flex-col items-stretch gap-2 whitespace-normal p-4 text-left ${
                  selected?.name === r.name ? 'border-primary ring-1 ring-primary' : ''
                }`}
                onClick={() => setSelected(r)}
                title="Click for availability + how it was made"
              >
                <span className="text-xl font-semibold">{r.name}</span>
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs text-muted-foreground">{r.handle}</span>
                  <Badge variant="secondary" className={TONE[bucket(r.score)]}>
                    {r.score}
                  </Badge>
                </span>
              </Button>
            </li>
          ))}
        </ul>
      )}

      {selected && avail && (
        <Card aria-live="polite" className="relative">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="absolute top-3 right-3"
            onClick={() => setSelected(null)}
            aria-label="Close"
          >
            ×
          </Button>
          <CardHeader>
            <CardTitle className="text-3xl font-bold">{selected.name}</CardTitle>
            <CardDescription className="flex items-center gap-2 font-mono">
              {selected.handle}
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => navigator.clipboard?.writeText(selected.name)}
              >
                Copy
              </Button>
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6 [grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr))]">
            <div className="grid content-start gap-2">
              <h4 className="text-sm font-semibold text-muted-foreground">Availability heuristic</h4>
              <Progress value={avail.likelihood} aria-label={`Likely free: ${avail.likelihood}%`} className="h-2.5" />
              <Badge variant="secondary" className={`self-start ${TONE[bucket(avail.likelihood)]}`}>
                {avail.label} · {avail.likelihood}% likely free
              </Badge>
              <ul className="list-disc pl-5 text-sm text-muted-foreground">
                {avail.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
              <p className="text-sm text-muted-foreground">Heuristic only, no live WHOIS. Verify:</p>
              <div className="flex flex-wrap gap-2">
                {avail.links.map((l) => (
                  <Button key={l.href} asChild variant="outline" size="sm">
                    <a href={l.href} target="_blank" rel="noopener noreferrer">
                      {l.label} ↗
                    </a>
                  </Button>
                ))}
              </div>
            </div>
            <div className="grid content-start gap-2">
              <h4 className="text-sm font-semibold text-muted-foreground">How this name was made</h4>
              <p>{selected.technique}</p>
              <p>
                Brandability score <b>{selected.score}</b>/100, from length, vowel balance,
                pronounceability + spelling.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {results.length === 0 && ai === 'idle' && (
        <p className="max-w-3xl text-muted-foreground">
          Pick a vibe, drop a keyword or two, and hit <b>Generate</b>. The list fills with
          fresh names. Click any name for availability + the trick behind it.
        </p>
      )}
    </section>
  )
}

const TONE: Record<'lo' | 'mid' | 'hi', string> = {
  hi: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200',
  mid: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  lo: 'bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-200',
}

function bucket(v: number): 'lo' | 'mid' | 'hi' {
  if (v < 40) return 'lo'
  if (v < 70) return 'mid'
  return 'hi'
}
