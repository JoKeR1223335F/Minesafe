import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GasChart } from './gas-chart';

describe('GasChart', () => {
  let component: GasChart;
  let fixture: ComponentFixture<GasChart>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GasChart],
    }).compileComponents();

    fixture = TestBed.createComponent(GasChart);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
