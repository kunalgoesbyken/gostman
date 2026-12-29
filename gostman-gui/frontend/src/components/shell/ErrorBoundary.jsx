import React from 'react'
import { AlertTriangle } from 'lucide-react'
import { Button } from '../ui/button'
import { EmptyState } from '../ui/emptyState'
import { APP_TEXT } from '../../lib/appText'

export const SCOPE_PANEL = 'panel'

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
    this.retry = () => this.setState({ error: null })
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error(error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    if (this.props.scope === SCOPE_PANEL) {
      return (
        <div role="alert" className="h-full min-h-0 flex-1 overflow-y-auto">
          <EmptyState
            icon={AlertTriangle}
            title={APP_TEXT.crash.panelTitle}
            description={APP_TEXT.crash.panelDescription(String(error))}
            className="whitespace-pre-line"
            action={<Button variant="outline" size="sm" onClick={this.retry}>{APP_TEXT.crash.retry}</Button>}
          />
        </div>
      )
    }

    return (
      <div className="h-dvh overflow-y-auto bg-background">
        <EmptyState
          icon={AlertTriangle}
          title={APP_TEXT.crash.title}
          description={APP_TEXT.crash.description(String(error))}
          className="whitespace-pre-line"
          action={<Button onClick={() => window.location.reload()}>{APP_TEXT.crash.reload}</Button>}
        />
      </div>
    )
  }
}
