import { TopBar } from '@/components/layout/AppShell';
import { BoardTab } from './BoardTab';

export function BoardScreen() {
  return (
    <div>
      <TopBar title="Конструктор щита" />
      <BoardTab />
    </div>
  );
}
