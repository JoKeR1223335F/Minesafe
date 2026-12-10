import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WorkerFilters } from './worker-filters';

describe('WorkerFilters', () => {
  let component: WorkerFilters;
  let fixture: ComponentFixture<WorkerFilters>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkerFilters],
    }).compileComponents();

    fixture = TestBed.createComponent(WorkerFilters);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
