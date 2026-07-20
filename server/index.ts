import {createApp} from './app.js'

const port = Number(process.env.PORT ?? 8787)

createApp().listen(port, () => {
  console.log(`OpenRank Radar is running at http://localhost:${port}`)
})
