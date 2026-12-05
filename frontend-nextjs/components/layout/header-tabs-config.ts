export type HeaderTabsConfig = {
  pathname: string
  label: string
  items: {
    value: string
    label: string
    href: string
    id: string
    panelId: string
  }[]
}

const settingsTabs: HeaderTabsConfig = {
  pathname: "/configuracoes",
  label: "Configurações do Sistema",
  items: [
    {
      value: "general",
      label: "Geral",
      href: "/configuracoes",
      id: "settings-general-tab",
      panelId: "settings-general-panel",
    },
    {
      value: "fees",
      label: "Taxas",
      href: "/configuracoes/taxas",
      id: "settings-fees-tab",
      panelId: "settings-fees-panel",
    },
  ],
}

// Seções do shell que exibem abas no cabeçalho de navegação.
const sections: HeaderTabsConfig[] = [settingsTabs]

export function resolveHeaderTabs(pathname: string) {
  return sections.find(
    (section) =>
      pathname === section.pathname ||
      pathname.startsWith(`${section.pathname}/`)
  )
}
