// Load local env file for development
require('dotenv').config({ path: '.env.local' })

const express = require('express')
const next = require('next')
const http = require('http')
const { Server } = require('socket.io')
const { Redis } = require('@upstash/redis')
const path = require('path')

const dev = process.env.NODE_ENV !== 'production'
const app = next({ dev })
const handle = app.getRequestHandler()

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN

let redis
if (REDIS_URL && REDIS_TOKEN) {
  redis = new Redis({ url: REDIS_URL, token: REDIS_TOKEN })
} else {
  console.warn('Upstash Redis env not set. History will be disabled.')
}

const ROOM_KEY = 'chat:room:main:messages'
const MAX_MESSAGES = 1000

app.prepare().then(() => {
  const server = express()
  const httpServer = http.createServer(server)
  const io = new Server(httpServer, {
    cors: { origin: '*' }
  })

  server.all('*', (req, res) => handle(req, res))

  io.on('connection', (socket) => {
    socket.data.nickname = null

    socket.on('join', async ({ nickname }) => {
      const name = nickname && nickname.trim() ? nickname.trim() : 'Anonymous'
      socket.data.nickname = name
      socket.join('main')

      // send history
      if (redis) {
        try {
          const items = await redis.lrange(ROOM_KEY, 0, 99) // last 100
          const parsed = items
            .reverse()
            .map((s) => {
              // If client from Redis returned an object already (some drivers may), use it
              if (s && typeof s === 'object') {
                return s
              }
              if (typeof s !== 'string') {
                console.warn('Non-string redis item (not object or string), skipping', s)
                return null
              }
              // skip clearly bogus stringification of an object
              if (s === '[object Object]') {
                console.warn('Skipping malformed redis item of value [object Object]')
                return null
              }
              try {
                return JSON.parse(s)
              } catch (err) {
                // handle other malformed entries gracefully by showing raw text
                console.warn('Invalid JSON in redis item, using raw string', s)
                return { id: 'legacy-' + Math.random().toString(36).slice(2, 9), nickname: 'Unknown', text: String(s), time: new Date().toISOString() }
              }
            })
            .filter(Boolean)
          socket.emit('history', parsed)
        } catch (err) {
          console.error('Redis read error', err)
        }
      }

      io.to('main').emit('system', { event: 'join', nickname: name, time: new Date().toISOString() })
    })

    socket.on('message', async ({ text }) => {
      const nickname = socket.data.nickname || 'Anonymous'
      const msg = { id: Date.now().toString() + '-' + Math.random().toString(36).slice(2, 9), nickname, text, time: new Date().toISOString() }
      io.to('main').emit('message', msg)

      if (redis) {
        try {
          await redis.lpush(ROOM_KEY, JSON.stringify(msg))
          await redis.ltrim(ROOM_KEY, 0, MAX_MESSAGES - 1)
        } catch (err) {
          console.error('Redis write error', err)
        }
      }
    })

    socket.on('typing', ({ isTyping }) => {
      const nickname = socket.data.nickname || 'Anonymous'
      socket.to('main').emit('typing', { nickname, isTyping })
    })

    socket.on('disconnect', () => {
      const nickname = socket.data.nickname || 'Anonymous'
      io.to('main').emit('system', { event: 'leave', nickname, time: new Date().toISOString() })
    })
  })

  const port = parseInt(process.env.PORT || '3000', 10)
  httpServer.listen(port, () => {
    console.log(`> Ready on http://localhost:${port}`)
  })
})
