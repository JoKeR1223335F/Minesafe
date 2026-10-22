import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WorkerAssignment } from './worker-assignment';

describe('WorkerAssignment', () => {
  let component: WorkerAssignment;
  let fixture: ComponentFixture<WorkerAssignment>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkerAssignment],
    }).compileComponents();

    fixture = TestBed.createComponent(WorkerAssignment);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
