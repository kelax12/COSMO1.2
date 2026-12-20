import { describe, it, expect } from 'vitest'
import { contientPhrase, depuisApiReddit, identifiantsReddit } from './collecte.mjs'

describe('collecte reddit', () => {
  it('garde un message qui contient la phrase exacte, ecarte le reste', () => {
    expect(contientPhrase({ titre: 'Looking for an Alternative to Asana', extrait: '' }, 'alternative to Asana')).toBe(true)
    expect(contientPhrase({ titre: 'Leaving the city', extrait: 'I use Notion daily' }, 'leaving Notion')).toBe(false)
  })

  it('convertit un commentaire de l API en signal', () => {
    const s = depuisApiReddit({ link_title: 'Team tool?', body: 'Our team hates &amp; ClickUp', permalink: '/r/x/comments/1/a/', created_utc: 0, author: 'u1', subreddit: 'x' })
    expect(s).toMatchObject({ titre: 'Team tool?', extrait: 'Our team hates & ClickUp', lien: 'https://www.reddit.com/r/x/comments/1/a/', pseudo: 'u1', sub: 'x' })
    expect(s.date).toBe('1970-01-01T00:00:00.000Z')
  })

  it('lit les identifiants dans l environnement, null sinon', () => {
    delete process.env.REDDIT_CLIENT_ID
    expect(identifiantsReddit()).toBeNull()
    process.env.REDDIT_CLIENT_ID = 'a'; process.env.REDDIT_CLIENT_SECRET = 'b'
    expect(identifiantsReddit()).toEqual({ id: 'a', secret: 'b' })
  })
})
