type Destination = {label: string; href: string; category: string; searchText: string};
export function indexNavigation(groups: {title: string; items: string[][]}[]): Destination[];
export function searchNavigation(destinations: Destination[], query: string): Destination[];
