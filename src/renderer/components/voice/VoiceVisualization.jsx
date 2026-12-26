import { useId } from 'react'
import { BrandMark, Icon } from '../Icon.jsx'

// The two fans cross at different heights, like the folds of a ribbon.
// Their paths never change between animation frames.
const threads = Array.from({ length: 36 }, (_, i) => (
  <path key={i} d={`M-12 ${98 + i * 1.9} C66 ${-10 + i * 3.5} 128 ${205 - i * 1.7} 206 ${88 + i * 2.7} S290 76 310 92`} />
))

export function VoiceVisualization({ state = 'idle' }) {
  const id = useId()
  const paint = name => 'url(#' + id + name + ')'

  return (
    <div className="voice" data-state={state} aria-hidden="true">
      <svg className="sphere" viewBox="0 0 260 260">
        <defs>
          <clipPath id={id + 'circle'}><circle cx="130" cy="130" r="119" /></clipPath>
          <radialGradient id={id + 'pearl'} cx="39%" cy="19%" r="83%">
            <stop stopColor="#fbfffd" />
            <stop offset=".32" stopColor="#bcf6ea" />
            <stop offset=".65" stopColor="#50c9bd" />
            <stop offset=".86" stopColor="#18a099" />
            <stop offset="1" stopColor="#b2f6e7" />
          </radialGradient>
          <linearGradient id={id + 'tide'} x1="0" y1="0" x2=".95" y2=".6">
            <stop stopColor="#83e7d0" />
            <stop offset=".42" stopColor="#109b94" />
            <stop offset=".75" stopColor="#03675f" />
            <stop offset="1" stopColor="#52d2bd" />
          </linearGradient>
          <linearGradient id={id + 'ripple'} x2=".92" y2=".3">
            <stop stopColor="#effffb" />
            <stop offset=".52" stopColor="#52e1cb" stopOpacity=".26" />
            <stop offset="1" stopColor="#defff7" />
          </linearGradient>
          <radialGradient id={id + 'rim'}>
            <stop offset=".76" stopColor="#fff" stopOpacity="0" />
            <stop offset=".97" stopColor="#d9fffa" stopOpacity=".36" />
            <stop offset="1" stopColor="#edfffb" stopOpacity=".84" />
          </radialGradient>
        </defs>
        <g clipPath={paint('circle')}>
          <circle cx="130" cy="130" r="119" fill={paint('pearl')} />
          <g className="tide">
            <path d="M-20 123Q49 2 143 85T284 52V213Q160 299-20 165Z" fill={paint('tide')} opacity=".4" />
            <path d="M-10 76C49 171 124 20 203 97S253 160 284 128V191C196 232 30 229-10 109Z" fill={paint('tide')} />
            <path d="M-12 125C55 4 155 240 285 72V171Q183 141 123 192T-12 153Z" fill={paint('tide')} opacity=".85" />
          </g>
          <g fill="none" strokeWidth=".82" stroke={paint('ripple')}>
            <g className="filaments" opacity=".76">{threads}</g>
            <g transform="translate(260 260) rotate(180)" opacity=".72">
              <g className="filaments reverse">{threads}</g>
            </g>
          </g>
          <circle cx="130" cy="130" r="119" fill={paint('rim')} />
        </g>
      </svg>
      <span className="voice-symbol">
        {state === 'completed' ? <Icon name="check" size={44} /> :
          state === 'error' ? <Icon name="alert" size={40} /> :
          state === 'processing' ? <span className="spinner" /> : <BrandMark />}
      </span>
    </div>
  )
}
