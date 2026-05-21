import { FE_STYLES, drawBar } from '../fe-shared';
import {
  Component, AfterViewInit, ViewChildren, QueryList,
  ElementRef, HostListener, effect,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { DataService } from '../../../core/services/data.service';
import { ChartService } from '../../../core/services/chart.service';

@Component({
  selector: 'app-frequency',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './frequency.component.html',
  styleUrls: ['./frequency.component.scss'],
  styles: [FE_STYLES],
})
export class Fe52Component implements AfterViewInit {

  @ViewChildren('ordCanvas') oc!: QueryList<ElementRef<HTMLCanvasElement>>;
  @ViewChildren('actCanvas') ac!: QueryList<ElementRef<HTMLCanvasElement>>;
  @ViewChildren('recCanvas') rc!: QueryList<ElementRef<HTMLCanvasElement>>;
  @ViewChildren('iptCanvas') ic!: QueryList<ElementRef<HTMLCanvasElement>>;

  constructor(public data: DataService, private charts: ChartService) {
    effect(() => {
      const segs = this.data.segments();
      const agg  = this.data.agg();
      const loading = this.data.loading();
      if (!loading && segs.length && Object.keys(agg).length) setTimeout(() => this.draw(), 80);
    });
  }

  ngAfterViewInit(): void { setTimeout(() => this.draw(), 150); setTimeout(() => this.draw(), 400); }
  @HostListener('window:resize') onResize(): void { this.draw(); }

  draw(): void {
    const segs = this.data.segments();
    const agg  = this.data.agg();
    if (!segs.length || !Object.keys(agg).length) return;

    const n = segs.map(s => s.name);
    const c = segs.map(s => s.color);

    drawBar(this.oc.first?.nativeElement, segs.map(s => agg[s.id].avg_orders),        c, n, false, 'Orders', 'Segment', ' orders');
    drawBar(this.ac.first?.nativeElement, segs.map(s => agg[s.id].avg_active_months), c, n, false, 'Months', 'Segment', ' mo');
    drawBar(this.rc.first?.nativeElement, segs.map(s => agg[s.id].avg_recency),       c, n, true,  'Days',   'Segment', 'd');
    drawBar(this.ic.first?.nativeElement, segs.map(s => agg[s.id].avg_ipt ?? 0),      c, n, true,  'Days',   'Segment', 'd');
  }
}