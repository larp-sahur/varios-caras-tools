import { planTurn } from './state.mjs'
self.onmessage = ({ data }) =>
  planTurn(data).then(
    (plan) => self.postMessage(plan),
    (error) =>
      setTimeout(() => {
        throw error
      }),
  )
