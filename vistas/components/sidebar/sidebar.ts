import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

export interface SidebarItem {
  id: string;
  label: string;
  icon: string;
  group?: string;
}

@Component({
  selector: 'ms-sidebar',
  standalone: true,
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SidebarComponent {
  readonly activeId = input('home');
  readonly alertCount = input(0);

  readonly navigate = output<string>();

  readonly navItems: SidebarItem[] = [
    { id: 'home', label: 'Inicio', icon: 'home', group: 'Operación' },
    {
      id: 'workers',
      label: 'Monitoreo de trabajadores',
      icon: 'users',
    },
    {
      id: 'env',
      label: 'Control ambiental',
      icon: 'wind',
    },
    {
      id: 'alerts',
      label: 'Gestión de alertas',
      icon: 'alert-triangle',
    },
    {
      id: 'devices',
      label: 'Dispositivos IoT',
      icon: 'cpu',
      group: 'Equipos y datos',
    },
    {
      id: 'gases',
      label: 'Registro de gases',
      icon: 'activity',
    },
    {
      id: 'history',
      label: 'Historial y reportes',
      icon: 'file-text',
    },
    {
      id: 'stats',
      label: 'Estadísticas',
      icon: 'chart-column',
    },
    {
      id: 'sim',
      label: 'Simulador IoT',
      icon: 'flask-conical',
      group: 'Sistema',
    },
    {
      id: 'cfg',
      label: 'Configuración',
      icon: 'settings',
    },
  ];

  readonly groupedItems = computed(() => {
    const groups: {
      title: string;
      items: SidebarItem[];
    }[] = [];

    let currentGroup = '';

    for (const item of this.navItems) {
      if (item.group) {
        currentGroup = item.group;

        groups.push({
          title: currentGroup,
          items: [item],
        });

        continue;
      }

      const lastGroup = groups[groups.length - 1];

      if (lastGroup) {
        lastGroup.items.push(item);
      } else {
        groups.push({
          title: '',
          items: [item],
        });
      }
    }

    return groups;
  });

  badgeFor(item: SidebarItem): number {
    return item.id === 'alerts' ? this.alertCount() : 0;
  }

  select(item: SidebarItem): void {
    this.navigate.emit(item.id);
  }
}
