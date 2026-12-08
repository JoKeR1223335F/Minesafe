import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WorkersOverview } from './workers-overview';

describe('WorkersOverview', () => {
  let component: WorkersOverview;
  let fixture: ComponentFixture<WorkersOverview>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkersOverview],
    }).compileComponents();

    fixture = TestBed.createComponent(WorkersOverview);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
