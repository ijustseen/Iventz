import { clock, dayKey, shift, type Listing, type Activity } from './model'

// Fictional fixtures use local wall time in Linz, including the summer offset.
export function samples(now: number) {
  const day = dayKey(new Date(now))
  function at(offset: number, time: string) {
    const d = shift(day, offset)
    const utc = Date.parse(d + 'T' + time + ':00Z')
    const hours = Number(clock(d + 'T12:00:00Z').slice(0, 2)) - 12
    return new Date(utc - hours * 3600000).toISOString()
  }
  const ago = (mins: number) => new Date(now - mins * 60000).toISOString()
  const fixtures = [
    [
      'Computer Vision Lab',
      'AI',
      'Workshop',
      'JKU',
      'Linz',
      'Campus AI Club',
      'Mira Novak',
      0,
      0,
      120,
      'Anyone else been wanting to try computer vision? I found a free hands-on workshop right here on campus.',
      'Build an object detector in Python in 90 minutes. Bring a laptop to follow along.',
    ],
    [
      'AI Builders Hackathon',
      'AI',
      'Hackathon',
      'Innovation Hub',
      'Vienna',
      'Builders Vienna',
      'Sam Berger',
      3,
      0,
      45,
      'I’m putting together a team from Linz for this hackathon in Vienna. I can handle the ML. Anyone up for design or frontend?',
      'Build an AI prototype in one day. You can apply solo and join a team at the kickoff.',
    ],
    [
      'Pitch & Pizza',
      'Startups',
      'Meetup',
      'Tabakfabrik',
      'Linz',
      'Linz Founders Club',
      'Tom Weber',
      1,
      0,
      1550,
      'Thinking of starting a project? This is a good place to meet other students building their own.',
      'Five student teams demo their first prototypes. Stay for pizza and meet potential co-founders.',
    ],
    [
      'Sound Garden',
      'Music',
      'Concert',
      'Donaulände',
      'Linz',
      'Garden Session',
      'Lea Wolf',
      2,
      12,
      1720,
      'Anyone bringing an instrument for the jam?',
      'Two local acts play live electronica and jazz by the Danube. The evening ends with an open jam session.',
    ],
    [
      'Open Source Night',
      'Tech',
      'Workshop',
      'Livestream',
      'Online',
      'Open Source Club',
      'Felix Mayer',
      4,
      0,
      2800,
      'I’m going to tackle my first pull request here. Join me!',
      'Pair with a maintainer and learn how to contribute to an open source project.',
    ],
    [
      'Robotics Open Lab',
      'AI',
      'Lab tour',
      'JKU',
      'Linz',
      'Open Robotics Club',
      'Lena Kim',
      0,
      0,
      3100,
      'We can walk over from the library together.',
      'Tour the robotics lab and try controlling a robotic arm. No experience needed.',
    ],
  ] as const
  const id = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
  function slot(
    n: number,
    offset: number,
    start: string,
    end: string,
    due: string | null = null,
    kind: 'registration' | 'application' = 'registration',
  ) {
    return {
      id: id(100 + n),
      start: at(offset, start),
      end: at(offset, end),
      due,
      kind: due ? kind : null,
      status: 'scheduled' as const,
    }
  }
  const dates = [
    [slot(0, 2, '17:30', '19:00', at(1, '20:00')), slot(6, 9, '17:30', '19:00', at(8, '20:00'))],
    [slot(1, 34, '09:00', '19:00', at(2, '23:59'), 'application')],
    [slot(2, 4, '18:30', '20:00')],
    [slot(3, 6, '20:00', '22:00')],
    [slot(4, 2, '18:30', '20:00')],
    [slot(5, 5, '16:30', '18:00')],
  ]
  const events: Listing[] = fixtures.map(
    (
      [title, topic, type, venue, city, organizer, author, cover, price, age, note, summary],
      i,
    ) => ({
      id: id(i),
      title,
      topic,
      type,
      venue,
      city,
      organizer,
      author,
      cover,
      price,
      note,
      summary,
      published: ago(age),
      slots: dates[i],
      source: null,
      origin: 'demo',
    }),
  )
  const replies = [
    [
      ['Lena Kim', 'I’m going too! Meet at the entrance at 17:15?', 24],
      ['Mira Novak', 'Sounds good! I’ll be at the main entrance to LIT.', 20],
      ['Felix Mayer', 'I’ll bring a power strip. We ran out of sockets last time.', 7],
    ],
    [
      ['Felix Mayer', 'I do frontend work and I’m looking for a team from Linz.', 42],
      ['Sam Berger', 'Just messaged you in the student chat!', 35],
    ],
    [['Lena Kim', 'Can I come and listen even if I don’t have an idea to pitch?', 14]],
    [['Lena Kim', 'Anyone want to cycle over from campus together?', 60]],
  ] as const
  const activity: Record<string, Activity> = {}
  events.forEach((e, i) => {
    activity[e.id] = {
      likes: [24, 31, 12, 8, 6, 17][i],
      comments: (replies[i] ?? []).map(([author, body, age], j) => ({
        id: String(j),
        author,
        body,
        created: ago(age),
        mine: false,
      })),
    }
  })
  return { events, activity }
}
