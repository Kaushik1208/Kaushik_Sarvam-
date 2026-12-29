
import { useState, useEffect } from 'react'

type Member = {
  id: number
  name: string
  last_call: string
}

type Props = {
  members: Member[]
  onSelect: (id: number) => void
}

export default function CallReminders({
  members,
  onSelect
}: Props) {
  const [now,setNow]=useState(()=>Date.now())
  useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),60000);return ()=>clearInterval(id)},[])
  const [intervals, setIntervals] = useState<
    Record<number, number>
  >(() => {
    try {
      return JSON.parse(
        localStorage.getItem('family-reminders') || '{}'
      )
    } catch {
      return {}
    }
  })

  function updateFrequency(id: number, days: number) {
    const updated = { ...intervals, [id]: days }
    setIntervals(updated)

    localStorage.setItem(
      'family-reminders',
      JSON.stringify(updated)
    )
  }

  function daysSince(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(value)) {
      return null
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
      return null
    }

    return Math.max(0, Math.floor(
      (now - date.getTime()) / 86400000
    ))
  }

  return (
    <section className="panel">
      <h3>Time to reconnect</h3>

      {!members.length && (
        <p>Add family members to set call reminders.</p>
      )}

      {members.map(member => {
        const days = daysSince(member.last_call)
        const frequency = intervals[member.id] || 7
        const due = days !== null && days >= frequency

        return (
          <div
            className={`reminder-card ${due ? 'due' : ''}`}
            key={member.id}
          >
            <strong>{member.name}</strong>

            <p>
              {days === null
                ? 'Set an exact last-call date in the profile'
                : `${days} days since last call`}
            </p>

            <label>
              Preferred call frequency
              <select
                value={frequency}
                onChange={e => updateFrequency(
                  member.id,
                  Number(e.target.value)
                )}
              >
                <option value={1}>Every day</option>
                <option value={3}>Every 3 days</option>
                <option value={7}>Every week</option>
                <option value={14}>Every 2 weeks</option>
                <option value={30}>Every month</option>
              </select>
            </label>

            <p>
              {days === null
                ? 'Call history unavailable'
                : due
                  ? 'A good time to reconnect!'
                  : 'You are keeping in touch.'}
            </p>

            <button onClick={() => onSelect(member.id)}>
              Select for conversation
            </button>
          </div>
        )
      })}
    </section>
  )
}
