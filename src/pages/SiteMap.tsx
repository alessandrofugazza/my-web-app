import { Link } from 'react-router-dom'
import { siteMap } from './siteMapData'
import type { SiteMapNode } from './siteMapData'

function SiteMapList({ nodes }: { nodes: SiteMapNode[] }) {
  return <ul>
    {nodes.map((node) => <li key={node.label + (node.href ?? '')}>
      {node.href ? <Link to={node.href}>{node.label}</Link> : node.label}
      {node.children && <SiteMapList nodes={node.children} />}
    </li>)}
  </ul>
}

export default function SiteMap() {
  return <>
    <h1 className="mb-4">Site map</h1>
    <SiteMapList nodes={siteMap} />
  </>
}
