import React from 'react'
import { AlertTriangle } from 'lucide-react'
import { Button } from '../ui/button'
import { EmptyState } from '../ui/emptyState'
import { APP_TEXT } from '../../lib/appText'
import { DIALOG_TEXT } from '../../lib/shell/dialogText'
import { cn } from '../../lib/utils'

export const SCOPE_PANEL = 'panel'

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
    this.retry = () => this.setState({ error: null })
    this.close = () => {
      this.props.onClose()
      this.retry()
    }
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

    if (this.props.scope === SCOPE_PANEL && this.props.compact) {
      return (
        <div role="alert" style={this.props.style} className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 border-border bg-background p-3 text-xs', this.props.className)}>
          <AlertTriangle className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
          <p className="min-w-0 flex-1 font-medium text-foreground">{APP_TEXT.crash.panelTitle}</p>
          <Button variant="outline" size="sm" onClick={this.retry}>{APP_TEXT.crash.retry}</Button>
          {this.props.onClose && <Button variant="outline" size="sm" onClick={this.close}>{DIALOG_TEXT.close}</Button>}
          <Button variant="outline" size="sm" onClick={() => window.location.reload()}>{APP_TEXT.crash.reload}</Button>
          <p title={String(error)} className="line-clamp-3 basis-full text-muted-foreground [overflow-wrap:anywhere]">{String(error)}</p>
        </div>
      )
    }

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
