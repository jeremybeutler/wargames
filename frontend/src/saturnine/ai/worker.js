import { decide } from './brain.js'

self.onmessage = ({ data }) => {
  try { self.postMessage({ id: data.id, action: decide(data.state) }) } catch (error) { self.postMessage({ id: data.id, error: String(error?.stack || error) }) }
}
