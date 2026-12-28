
import { useEffect, useRef, useState } from 'react'

type Props = {
  file: File | null
  onRecording: (file: File | null) => void
  disabled: boolean
}

export default function VoiceRecorder({
  file,
  onRecording,
  disabled
}: Props) {
  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const timer = useRef<number | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  const mounted = useRef(true)

  const [recording, setRecording] = useState(false)
  const [starting, setStarting] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    mounted.current = true

    return () => {
      mounted.current = false

      if (timer.current !== null) {
        window.clearInterval(timer.current)
      }

      if (recorder.current?.state === 'recording') {
        recorder.current.stop()
      }

      stream.current?.getTracks().forEach(
        track => track.stop()
      )
    }
  }, [])

  useEffect(() => {
    if (!file || !audio.current) return

    const url = URL.createObjectURL(file)
    audio.current.src = url

    return () => URL.revokeObjectURL(url)
  }, [file])

  function stopRecording() {
    if (recorder.current?.state === 'recording') {
      recorder.current.stop()
    }

    if (timer.current !== null) {
      window.clearInterval(timer.current)
      timer.current = null
    }
  }

  async function startRecording() {
    setError('')
    setSeconds(0)
    setStarting(true)

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone access unavailable')
      }

      const mic = await navigator.mediaDevices.getUserMedia({
        audio: true
      })

      if (!mounted.current) {
        mic.getTracks().forEach(track => track.stop())
        return
      }

      stream.current = mic

      const formats = [
        'audio/webm;codecs=opus',
        'audio/mp4',
        'audio/webm'
      ]

      const mimeType = formats.find(type =>
        MediaRecorder.isTypeSupported(type)
      )

      const mediaRecorder = new MediaRecorder(
        mic, mimeType ? { mimeType } : undefined
      )

      recorder.current = mediaRecorder

      const chunks: Blob[] = []

      mediaRecorder.ondataavailable = event => {
        if (event.data.size) chunks.push(event.data)
      }

      mediaRecorder.onstop = () => {
        mic.getTracks().forEach(track => track.stop())

        if (!mounted.current) return

        const type = (
          mediaRecorder.mimeType || 'audio/webm'
        ).split(';')[0].trim()

        const extension = type.includes('mp4')
          ? 'm4a' : 'webm'

        const blob = new Blob(chunks, { type })

        if (blob.size > 0) {
          onRecording(new File(
            [blob],
            `family-recording.${extension}`,
            { type }
          ))
        }

        setRecording(false)
      }

      onRecording(null)
      mediaRecorder.start()
      setRecording(true)

      const startedAt = Date.now()

      timer.current = window.setInterval(() => {
        const elapsed = Math.floor(
          (Date.now() - startedAt) / 1000
        )

        setSeconds(elapsed)

        // Leave a small buffer for the API's 30s limit.
        if (elapsed >= 28) {
          stopRecording()
        }
      }, 250)

    } catch {
      stream.current?.getTracks().forEach(
        track => track.stop()
      )
      setError('Unable to record. Check microphone permission.')
    } finally {
      if (mounted.current) setStarting(false)
    }
  }

  return (
    <div className="recorder-box">
      <h3>Record a voice message</h3>

      <div className="actions">
        {!recording ? (
          <button
            className="primary"
            disabled={disabled || starting}
            onClick={startRecording}
          >
            {starting ? 'Opening microphone...' : 'Start recording'}
          </button>
        ) : (
          <button onClick={stopRecording}>
            Stop recording
          </button>
        )}
      </div>

      <p>
        {recording
          ? `Recording: ${seconds}s / 28s`
          : 'Record a short family message.'}
      </p>

      {file && !recording && (
        <>
          <p>Selected: {file.name}</p>
          <audio ref={audio} controls />

          <button
            disabled={disabled}
            onClick={() => onRecording(null)}
          >
            Clear recording
          </button>
        </>
      )}

      {error && <p className="error">{error}</p>}
    </div>
  )
}
