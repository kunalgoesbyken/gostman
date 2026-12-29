import RUN_LIMITS from '../../../../../runner/limits.json'

const { streamSeconds: RUN_STREAM_SECONDS, streamEvents: RUN_STREAM_EVENTS } = RUN_LIMITS

export function withRunStreamBudget(request) {
  if (!request.options?.stream) return request
  const { streamMaxSeconds, streamMaxEvents } = request.options
  return {
    ...request,
    options: {
      ...request.options,
      streamMaxSeconds: streamMaxSeconds > 0 ? streamMaxSeconds : RUN_STREAM_SECONDS,
      streamMaxEvents: streamMaxEvents > 0 ? streamMaxEvents : RUN_STREAM_EVENTS,
    },
  }
}
