import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GasLevelChart } from './gas-level-chart';

describe('GasLevelChart', () => {
  let component: GasLevelChart;
  let fixture: ComponentFixture<GasLevelChart>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GasLevelChart],
    }).compileComponents();

    fixture = TestBed.createComponent(GasLevelChart);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
