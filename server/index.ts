import {createApp} from './app.js'

try {
  process.loadEnvFile('.env')
} catch {
  // Environment variables may be supplied directly by the host instead of a local .env file.
}

const port = Number(process.env.PORT ?? 8787)

createApp().listen(port, () => {
  console.log(`OpenRank Radar is running at http://localhost:${port}`)
})
