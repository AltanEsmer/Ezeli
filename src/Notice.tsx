import type { ReactNode } from 'react'

export function Notice({ as: Tag = 'div', title, body, children }: { as?: 'main' | 'div'; title: string; body: string; children?: ReactNode }) {
  return (
    <Tag className="notice">
      <div>
        <p className="brand">Ezeli</p>
        <h1>{title}</h1>
        <p>{body}</p>
        {children}
      </div>
    </Tag>
  )
}
