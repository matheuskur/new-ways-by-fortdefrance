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

const customersTabs: HeaderTabsConfig = {
  pathname: "/clientes",
  label: "Clientes",
  items: [
    {
      value: "search",
      label: "Buscar",
      href: "/clientes",
      id: "customers-search-tab",
      panelId: "customers-search-panel",
    },
    {
      value: "new",
      label: "Novo",
      href: "/clientes/novo",
      id: "customers-new-tab",
      panelId: "customers-new-panel",
    },
  ],
}

// Seções do shell que exibem abas no cabeçalho de navegação.
const sections: HeaderTabsConfig[] = [settingsTabs, customersTabs]

export function resolveHeaderTabs(pathname: string) {
  return sections.find(
    (section) =>
      pathname === section.pathname ||
      pathname.startsWith(`${section.pathname}/`)
  )
}
